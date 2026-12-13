// Step 12 part 2: when something goes wrong. No internet (the Supabase server can't be reached: its requests are
// blocked, the app itself still loads), a server error, two tabs, another device, and two devices making the same
// repeating item. node offline.cjs <path to app/.env.test> [width]
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, MOD } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const errors = [];
  const fails = [];
  const ok = (cond, what) => (cond ? console.log('ok  ', what) : (fails.push(what), console.log('FAIL', what)));
  // per page: 'ok' | 'offline' (requests to Supabase fail) | 'error' (Supabase answers 500)
  const net = new Map();
  const page = async (ctx) => {
    const p = await ctx.newPage();
    await p.setViewport({ width: W, height: 900 });
    net.set(p, 'ok');
    await p.setRequestInterception(true);
    p.on('request', (r) => {
      const mode = net.get(p);
      if (!r.url().includes('supabase.co') || mode === 'ok') return r.continue();
      if (mode === 'offline') return r.abort('internetdisconnected');
      if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      return r.respond({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"test: server problem"}' });
    });
    // blocked requests and the test's 500 answers are expected; anything else is an error
    p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Saving failed: .*test: server problem|ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text()) && errors.push('CONSOLE ' + m.text()));
    return p;
  };
  const S = (p, fn, arg) => p.evaluate(async (fn, arg) => {
    const s = await window.__mod('budget/store');
    return new Function('s', 'arg', 'return (' + fn + ')(s, arg)')(s, arg);
  }, fn.toString(), arg);
  const settle = (p) => S(p, async (s) => { await new Promise((r) => setTimeout(r, 400)); await s.flushSaves(); return { unsaved: s.unsaved.value, connection: s.connection.value }; });
  const bar = (p) => p.evaluate(() => document.querySelector('[data-sync-bar]')?.innerText.trim() || '');
  const titles = (p) => S(p, (s) => s.budget.value.items.map((i) => i.title).sort());
  const month = new Date().toISOString().slice(0, 7);
  const add = (p, title, extra = {}) => S(p, (s, a) => {
    const g = a.extra.group || 'expenses';
    const c = s.budget.value.categories.find((c) => c.group === g);
    s.addItem({ group: g, title: a.title, categoryId: c.id, placeId: s.otherPlace().id, amount: 1000, date: a.month + '-03', done: false, ...a.extra });
  }, { title, month, extra });

  // ---- laptop, online
  const laptop = await page(b);
  await logIn(laptop, env);
  await add(laptop, 'Online one');
  ok((await settle(laptop)).unsaved === false, 'online: saved');
  ok((await bar(laptop)) === '', 'online: no bar');

  // ---- no internet: keep working, the bar says the changes wait
  net.set(laptop, 'offline');
  await add(laptop, 'Offline bread');
  let st = await settle(laptop);
  ok(st.unsaved && st.connection === 'offline', 'offline: the change waits (' + JSON.stringify(st) + ')');
  await sleep(300);
  ok((await bar(laptop)).includes('No connection. We’ll save your changes when you’re back online.'), 'offline: the bar says so');
  ok(await laptop.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('hbp-v2-cache:') && localStorage.getItem(k).includes('Offline bread'))), 'the change is kept in this browser');

  // the tab is closed and opened again, still offline: the change is still there
  await laptop.reload(); await sleep(2500); await laptop.evaluate(MOD);
  ok(await laptop.evaluate(() => location.pathname === '/'), 'offline reload: the app opens (from this browser’s copy)');
  ok((await titles(laptop)).includes('Offline bread'), 'offline reload: the waiting change is there');
  ok(await S(laptop, (s) => s.unsaved.value), 'offline reload: still marked as waiting');

  // Log out offline: refused, nothing lost
  await laptop.evaluate(async () => (await window.__mod('budget/account')).logOut()); await sleep(500);
  ok(await laptop.evaluate(() => location.pathname === '/' && document.body.innerText.includes('Some changes aren’t saved yet')), 'offline Log out: stays logged in, with a message');

  // the connection comes back: the change goes to the server
  net.set(laptop, 'ok');
  await laptop.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(2500);
  st = await settle(laptop);
  ok(!st.unsaved && st.connection === 'online', 'back online: saved (' + JSON.stringify(st) + ')');
  ok((await bar(laptop)) === '', 'back online: the bar is gone');

  // ---- a server problem: the bar offers Try again
  net.set(laptop, 'error');
  await add(laptop, 'During a server problem');
  st = await settle(laptop);
  await sleep(300);
  ok(st.connection === 'failed' && (await bar(laptop)).includes('couldn’t be saved'), 'server problem: the bar says the changes couldn’t be saved');
  net.set(laptop, 'ok');
  await laptop.evaluate(() => [...document.querySelectorAll('[data-sync-bar] button')].find((x) => x.innerText.trim() === 'Try again')?.click());
  await sleep(1500);
  ok((await bar(laptop)) === '' && !(await S(laptop, (s) => s.unsaved.value)), 'Try again: saved, the bar is gone');

  // ---- a second tab of the same browser follows at once
  const tab2 = await page(b);
  await tab2.goto(laptop.url()); await sleep(2500); await tab2.evaluate(MOD);
  await add(laptop, 'From tab one'); await sleep(800);
  ok((await titles(tab2)).includes('From tab one'), 'another tab of this browser shows the change at once');
  await add(tab2, 'From tab two'); await sleep(800);
  ok((await titles(laptop)).includes('From tab two'), '…and the other way round');
  await settle(laptop); await settle(tab2);
  await tab2.close(); net.delete(tab2);

  // ---- another device: the change shows when the person comes back to the app
  const phoneCtx = await b.createBrowserContext();
  const phone = await page(phoneCtx);
  await logIn(phone, env, { keep: true });
  ok(JSON.stringify(await titles(phone)) === JSON.stringify(await titles(laptop)), 'the phone opens with the laptop’s budget');
  await add(phone, 'From the phone');
  await settle(phone);
  ok(!(await titles(laptop)).includes('From the phone'), 'the laptop doesn’t change by itself');
  await sleep(3200);
  await laptop.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(2500);
  ok((await titles(laptop)).includes('From the phone'), 'coming back to the laptop: the phone’s change is there');

  // ---- both devices make the same month's repeating item: one copy on the server, no error
  await add(laptop, 'Weekly bin', { repeat: { kind: 'weekly', interval: 1, weekdays: [2] } });
  await settle(laptop);
  await sleep(3200);
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(2500);
  const next = await S(laptop, (s) => { const d = new Date(); d.setMonth(d.getMonth() + 3, 1); return d.toISOString().slice(0, 7); });
  net.set(laptop, 'offline');
  await S(laptop, (s, m) => s.ensureMonth(m), next);
  await S(phone, (s, m) => s.ensureMonth(m), next);
  st = await settle(phone);
  ok(!st.unsaved, 'the phone saved its repeating items');
  net.set(laptop, 'ok');
  await laptop.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(4000);
  st = await settle(laptop);
  ok(!st.unsaved && st.connection === 'online', 'the laptop’s copies were skipped without an error (' + JSON.stringify(st) + ')');
  const bins = async (p) => S(p, (s, m) => s.budget.value.items.filter((i) => i.title === 'Weekly bin' && i.date.startsWith(m)).map((i) => i.id).sort().join(), next);
  ok((await bins(laptop)) !== '' && (await bins(laptop)) === (await bins(phone)), 'both devices show the same, single set of repeating items');
  const serverCount = await laptop.evaluate(async (m) => {
    const { supabase } = await window.__mod('lib/supabase');
    const { data } = await supabase.from('items').select('id').eq('title', 'Weekly bin').gte('date', m + '-01').lt('date', (([y, mo]) => (mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`))(m.split('-').map(Number)) + '-01');
    return data.length;
  }, next);
  ok(serverCount === (await bins(laptop)).split(',').length, 'the server has one copy per date (' + serverCount + ')');

  // ---- Log out online: the copy leaves this browser
  await laptop.evaluate(async () => (await window.__mod('budget/account')).logOut()); await sleep(1500);
  ok(await laptop.evaluate(() => location.pathname === '/login' && !Object.keys(localStorage).some((k) => k.startsWith('hbp-v2-cache:'))), 'Log out: no copy of the budget left in this browser');

  // clean up: an empty account again
  await logIn(laptop, env);
  await b.close();
  if (errors.length) fails.push('console: ' + errors.slice(0, 5).join(' / '));
  console.log(fails.length ? '\nFAIL\n' + fails.join('\n') : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
