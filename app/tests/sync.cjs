// Step 12 part 1: the budget on the server. Changes made in one browser ("laptop") show in another one ("phone")
// after it logs in: items, repeating items, plans, start of month, categories, places, goals, preferences, photo,
// deleting with moving, Undo, and restoring a backup (the demo's, about 350 items).
// node sync.cjs <path to app/.env.test>
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, MOD } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const errors = [];
  const page = async (ctx) => {
    const p = await ctx.newPage();
    await p.setViewport({ width: 1440, height: 900 });
    p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push('CONSOLE ' + m.text()));
    return p;
  };
  const fails = [];
  const ok = (cond, what) => (cond ? console.log('ok  ', what) : fails.push(what));
  const S = (p, fn, arg) => p.evaluate(async (fn, arg) => {
    const s = await window.__mod('budget/store');
    return new Function('s', 'arg', 'return (' + fn + ')(s, arg)')(s, arg);
  }, fn.toString(), arg);
  const saved = (p) => S(p, async (s) => { await new Promise((r) => setTimeout(r, 400)); await s.flushSaves(); return s.saveFailed.value; });
  // the budget without order (the server returns rows in its own order)
  const snapshot = (p) => S(p, (s) => {
    const b = JSON.parse(JSON.stringify(s.budget.value));
    const by = (a) => a.sort((x, y) => x.id.localeCompare(y.id));
    for (const k of ['categories', 'places', 'goals', 'items', 'rules']) by(b[k]);
    b.rules.forEach((r) => r.done.sort());
    const sortObj = (o) => (Array.isArray(o) ? o.map(sortObj) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortObj(o[k])])) : o);
    return JSON.stringify(sortObj(b));
  });
  const prefsOf = (p) => S(p, (s) => JSON.stringify({ c: s.prefs.currency, t: s.prefs.theme, v: s.prefs.sectionView, ch: s.prefs.chartNow }));

  // ---- laptop: a new, empty account
  const laptop = await page(b);
  await logIn(laptop, env);
  ok((await S(laptop, (s) => s.budget.value.categories.filter((c) => !c.other).map((c) => c.name).sort().join())) === 'Eating out,Emergency fund,Groceries,Loan,Rent,Salary', 'a new account gets the starter categories');
  ok((await S(laptop, (s) => s.budget.value.items.length)) === 0, 'empty budget');

  // ---- changes of every kind
  const ids = await S(laptop, (s) => {
    const month = new Date().toISOString().slice(0, 7);
    const cat = (g, n) => s.budget.value.categories.find((c) => c.group === g && c.name === n).id;
    const place = s.addPlace('expenses', 'Biedronka');
    const goal = s.addGoal('Holiday');
    s.updateGoal(goal.id, { target: 500000, deadline: month + '-28' });
    const base = { categoryId: cat('expenses', 'Groceries'), placeId: place.id, done: false };
    const a = s.addItem({ ...base, group: 'expenses', title: 'Bread', amount: 1250, formula: '5+7,5', date: month + '-02', goalId: goal.id, note: 'fresh' });
    s.addItem({ ...base, group: 'bills', title: 'Rent', categoryId: cat('bills', 'Rent'), placeId: s.otherPlace().id, amount: 250000, date: month + '-10', repeat: { kind: 'monthly', interval: 1 } });
    s.addItem({ ...base, group: 'savings', title: 'Fund out', categoryId: cat('savings', 'Emergency fund'), placeId: s.otherPlace().id, amount: 80000, date: month + '-05', direction: 'withdrawal', purpose: 'everyday' });
    s.addItem({ ...base, group: 'expenses', title: 'Weekly', amount: 3000, date: month + '-01', repeat: { kind: 'weekly', interval: 1, weekdays: [1, 4] } });
    s.ensureMonth(month);
    s.setOpening(month, 123456);
    s.setGroupDefaultPlan('expenses', 300000);
    s.setCategoryDefaultPlan(cat('expenses', 'Groceries'), 150000);
    s.setMonthPlan(month, { categoryId: cat('expenses', 'Groceries') }, 170000);
    s.setMonthPlan(month, { group: 'debt' }, null);
    s.toggleDone(a.id);
    s.prefs.currency = 'EUR';
    s.prefs.sectionView.expenses = 'categories';
    s.prefs.chartNow = 'balance';
    return { month, eating: cat('expenses', 'Eating out'), groceries: cat('expenses', 'Groceries') };
  });
  ok((await saved(laptop)) === false, 'changes saved without a server error');
  const photo = await laptop.evaluate(async () => {
    const pr = await window.__mod('budget/profile');
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const url = c.toDataURL('image/jpeg', 0.8);
    return (await pr.savePhoto(url)) ? url : '';
  });
  ok(!!photo, 'photo saved');

  // ---- phone: another browser logs in to the same account
  const phoneCtx = await b.createBrowserContext();
  const phone = await page(phoneCtx);
  await logIn(phone, env, { keep: true });
  const lap = await snapshot(laptop);
  ok(lap === (await snapshot(phone)), 'the phone shows the same budget as the laptop');
  ok((await S(phone, (s) => s.budget.value.items.length)) >= 6, 'items, repeating items included: ' + (await S(phone, (s) => s.budget.value.items.length)));
  ok((await prefsOf(phone)) === (await prefsOf(laptop)), 'preferences (currency, views) the same');
  ok((await phone.evaluate(async () => (await window.__mod('budget/profile')).profile.photo)) === photo, 'photo the same');
  ok(await phone.evaluate(() => document.body.innerText.includes('€')), 'the phone shows the amounts in EUR');

  // ---- delete a used category with moving, then Undo, on the phone; the laptop reloads and sees it
  await S(phone, (s, ids) => s.deleteCategory(ids.groceries, ids.eating, true), ids);
  ok((await saved(phone)) === false, 'delete & move saved');
  await laptop.reload(); await sleep(2500); await laptop.evaluate(MOD);
  ok((await snapshot(laptop)) === (await snapshot(phone)), 'after delete & move: the same on both');
  ok(!(await S(laptop, (s, id) => s.budget.value.categories.some((c) => c.id === id), ids.groceries)), 'Groceries gone on the laptop');
  await S(phone, (s) => s.undo());
  ok((await saved(phone)) === false, 'Undo saved');
  await laptop.reload(); await sleep(2500); await laptop.evaluate(MOD);
  ok((await snapshot(laptop)) === lap, 'after Undo: back to what it was');

  // ---- delete a category and add one with the same name in one go
  await S(phone, (s) => { const c = s.addCategory('expenses', 'Fun'); s.deleteCategory(c.id); s.addCategory('expenses', 'Fun'); });
  ok((await saved(phone)) === false, 'a name freed and taken again in one save');

  // ---- restore a backup (the demo's) on the laptop
  const n = await S(laptop, (s) => { s.openDemo(); const bk = s.makeBackup(); s.closeDemo(); s.restoreBackup(bk); return s.budget.value.items.length; });
  ok((await saved(laptop)) === false, 'backup restored on the server: ' + n + ' items');
  await phone.reload(); await sleep(3000); await phone.evaluate(MOD);
  const np = await S(phone, (s) => s.budget.value.items.length);
  const nl = await S(laptop, (s) => s.budget.value.items.length);
  ok(np === nl, `the phone has the backup’s items (phone ${np}, laptop ${nl}, restored ${n})`);
  { const x = await snapshot(phone), y = await snapshot(laptop); let i = 0; while (i < x.length && x[i] === y[i]) i++;
    ok(x === y, 'the phone shows the same restored budget' + (x === y ? '' : ': phone …' + x.slice(i - 150, i + 80) + ' / laptop …' + y.slice(i - 150, i + 80))); }
  ok((await S(phone, (s) => s.budget.value.categories.filter((c) => c.other).length)) === 5, 'still one built-in Other per group');

  // ---- clean up: an empty account again
  await logIn(laptop, env);
  await b.close();
  const errs = errors.filter((e) => !e.includes('favicon'));
  if (errs.length) fails.push('console: ' + errs.slice(0, 5).join(' / '));
  console.log(fails.length ? '\nFAIL\n' + fails.join('\n') : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
