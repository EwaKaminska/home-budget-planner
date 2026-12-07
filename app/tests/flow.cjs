// Clicks through Settings and checks the results in the data and on the Month page.
// Logs in a test account through the browser storage (login screens: tests/auth.cjs); its keys end with ':t'.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const W = +(process.argv[2] || 1440);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  const errors = [];
  p.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && errors.push('CONSOLE ' + m.text()));
  const fails = []; const ok = (cond, what) => { if (!cond) fails.push(what); else console.log('ok  ', what); };
  await p.goto('http://localhost:5173/'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('hbp-v2-accounts', JSON.stringify({ t: { id: 't', email: 'test@example.com', name: 'Test', tourSeen: true, startDone: true } })); localStorage.setItem('hbp-v2-session', 't'); }); await p.reload(); await p.waitForSelector('button');
  await p.evaluate(`window.__mod = (n) => { const e = performance.getEntriesByType('resource').filter(r => r.name.includes('/src/' + n + '.ts')).sort((a,b)=>a.startTime-b.startTime)[0]; return import(e ? e.name : '/src/' + n + '.ts'); };`);
  const S = (fn, arg) => p.evaluate(async (fn, arg) => { const s = await window.__mod('budget/store'); return new Function('s', 'arg', 'return (' + fn + ')(s, arg)')(s, arg); }, fn.toString(), arg);
  const clickText = (sel, text) => p.evaluate((sel, text) => { const el = [...document.querySelectorAll(sel)].find(e => e.innerText.trim() === text || e.getAttribute('aria-label') === text); if (!el) throw new Error('not found: ' + text); el.click(); }, sel, text);
  const go = async (path) => { await p.evaluate((path) => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')); }, path); await sleep(300); };
  const toast = () => p.evaluate(() => [...document.querySelectorAll('[role=status], [aria-live]')].map(e => e.innerText).join(' | '));

  // own data: the built-in Other in every group
  ok((await S(s => s.budget.value.categories.filter(c => c.other).length)) === 5, 'empty budget has 5 built-in Other categories');
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('See an example')).click()); await sleep(300);
  ok((await S(s => s.budget.value.categories.filter(c => c.other).length)) === 5, 'demo has 5 built-in Other categories');
  const before = await S(s => { const t = s.totals(s.budget.value.anchorMonth ? s.budget.value.anchorMonth : new Date().toISOString().slice(0,7)); return t; });
  const totalsNow = () => S(s => { const m = new Date().toISOString().slice(0, 7); const t = s.totals(m); return [t.expenses, t.bills, t.debt, t.deposits, t.income, t.forecast]; });
  const t0 = await totalsNow();

  // ---- Categories: delete Groceries (used) -> window, move to Other
  await go('/settings/categories');
  const groc = await S(s => { const c = s.budget.value.categories.find(c => c.name === 'Groceries'); return { id: c.id, n: s.usage('categoryId', c.id) }; });
  await clickText('button', 'Delete Groceries'); await sleep(300);
  const dlg = await p.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText);
  ok(dlg && dlg.includes(`${groc.n.items} items use “Groceries”`) && dlg.includes('Move them to'), 'delete window says how many items use it: ' + JSON.stringify(dlg));
  ok(await p.evaluate(() => { const s = document.querySelector('[role=alertdialog] select'); return s.options[s.selectedIndex].text === 'Other'; }), 'Other is preselected');
  ok(await p.evaluate(() => [...document.querySelector('[role=alertdialog] select').options].every(o => o.text !== 'Groceries')), 'the deleted category is not offered');
  await clickText('[role=alertdialog] button', 'Delete & move'); await sleep(300);
  ok(!(await p.$('[role=alertdialog]')), 'window closed');
  const after = await S((s, id) => ({ left: s.budget.value.items.filter(i => i.categoryId === id).length + s.budget.value.rules.filter(r => r.template.categoryId === id).length, gone: !s.budget.value.categories.some(c => c.id === id) }), groc.id);
  ok(after.left === 0 && after.gone, 'Groceries gone, no item or rule points to it');
  const t1 = await totalsNow();
  ok(JSON.stringify(t0) === JSON.stringify(t1), 'month sums unchanged after delete & move');
  ok((await toast()).includes('items moved to “Other”'), 'toast says items moved: ' + await toast());
  await clickText('button', 'Undo'); await sleep(200);
  ok(await S(s => s.budget.value.categories.some(c => c.name === 'Groceries')), 'Undo brings Groceries back');

  // ---- delete an unused category: no window
  await S(s => s.addCategory('bills', 'Tmp unused'));
  await sleep(100);
  await clickText('button', 'Delete Tmp unused'); await sleep(200);
  ok(!(await p.$('[role=alertdialog]')) && !(await S(s => s.budget.value.categories.some(c => c.name === 'Tmp unused'))), 'unused category deleted without a window');

  // ---- rename with the pencil; a taken name is refused
  await clickText('button', 'Rename Eating out'); await sleep(150);
  await p.keyboard.down('Meta'); await p.keyboard.press('a'); await p.keyboard.up('Meta');
  await p.keyboard.type('Gifts'); await p.keyboard.press('Enter'); await sleep(150);
  ok((await p.evaluate(() => document.body.innerText)).includes('“Gifts” already exists.'), 'taken name refused');
  await p.evaluate(() => { const i = document.activeElement; i.value = ''; i.dispatchEvent(new Event('input')); });
  await p.keyboard.type('Restaurants'); await p.keyboard.press('Enter'); await sleep(150);
  ok(await S(s => s.budget.value.categories.some(c => c.name === 'Restaurants' && c.group === 'expenses')), 'renamed to Restaurants');
  ok(!(await p.$('[aria-label="Rename Other"]')) && !(await p.$('[aria-label="Delete Other"]')), 'Other has no rename/delete');

  // ---- add a category with Enter, field stays open
  await p.evaluate(() => { const sec = document.querySelector('section[aria-labelledby="set-debt"]'); [...sec.querySelectorAll('button')].find(b => b.innerText.includes('Add category')).click(); }); await sleep(150);
  await p.keyboard.type('Student loan'); await p.keyboard.press('Enter'); await sleep(100);
  await p.keyboard.type('Mortgage'); await p.keyboard.press('Enter'); await sleep(100); await p.keyboard.press('Escape');
  ok(await S(s => ['Student loan', 'Mortgage'].every(n => s.budget.value.categories.some(c => c.name === n && c.group === 'debt' && !c.month))), 'two Debt categories added in a row');

  // ---- default plan: Debt / Car loan 1200 -> month tile Debt shows the plan (no own group plan)
  await clickText('button', 'Default plan for Car loan'); await sleep(150);
  await p.keyboard.type('1200'); await p.keyboard.press('Enter'); await sleep(150);
  ok(await S(s => s.budget.value.categories.find(c => c.name === 'Car loan').plan === 120000), 'Car loan default plan saved');
  ok(await S(s => s.groupPlan(new Date().toISOString().slice(0, 7), 'debt').value === 120000), 'Debt group plan = sum of category plans');
  // group default plan, then clear it
  await clickText('button', 'Default plan for Debt'); await sleep(150);
  await p.keyboard.type('1500'); await p.keyboard.press('Enter'); await sleep(150);
  ok(await S(s => s.budget.value.plans.groups.debt === 150000), 'Debt group default plan saved');
  await clickText('button', 'Default plan for Debt'); await sleep(150);
  await p.evaluate(() => { const i = document.activeElement; i.value = ''; i.dispatchEvent(new Event('input')); }); await p.keyboard.press('Enter'); await sleep(150);
  ok(await S(s => s.budget.value.plans.groups.debt === undefined), 'clearing the group plan goes back to the sum');

  // ---- one-month category: make it general
  const om = await S(s => { const c = s.budget.value.categories.find(c => c.month); return { id: c.id, name: c.name }; });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.startsWith('One-month categories')).click()); await sleep(150);
  console.log('om', JSON.stringify(om));
  await clickText('button', 'Use in every month'); await sleep(150);
  console.log('after', JSON.stringify(await S((s, id) => s.budget.value.categories.find(c => c.id === id) ?? s.budget.value.categories.filter(c=>c.name===arg), om.id)));
  ok(await S((s, id) => !s.budget.value.categories.find(c => c.id === id).month, om.id), `one-month "${om.name}" is now general`);

  // ---- Places: untick a group, delete a used place
  await go('/settings/places');
  const lidl = await S(s => { const pl = s.budget.value.places.find(p => p.name === 'Lidl'); return { id: pl.id, n: s.usage('placeId', pl.id).items }; });
  await p.evaluate(() => { const li = [...document.querySelectorAll('li')].find(l => l.innerText.startsWith('Lidl')); [...li.querySelectorAll('label')].find(l => l.innerText.trim() === 'Bills').querySelector('button').click(); }); await sleep(150);
  ok(await S(s => s.budget.value.places.find(p => p.name === 'Lidl').groups.join() === 'expenses,bills'), 'Lidl ticked for Bills');
  await p.evaluate(() => { const li = [...document.querySelectorAll('li')].find(l => l.innerText.startsWith('Lidl')); [...li.querySelectorAll('label')].find(l => l.innerText.trim() === 'Expenses').querySelector('button').click(); }); await sleep(100);
  await p.evaluate(() => { const li = [...document.querySelectorAll('li')].find(l => l.innerText.startsWith('Lidl')); [...li.querySelectorAll('label')].find(l => l.innerText.trim() === 'Bills').querySelector('button').click(); }); await sleep(150);
  ok(await S(s => s.budget.value.places.find(p => p.name === 'Lidl').groups.join() === 'bills'), 'the last group can\'t be unticked (Bills stays)');
  await clickText('button', 'Delete Lidl'); await sleep(250);
  ok((await p.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText || '')).includes(`${lidl.n} items use “Lidl”`), 'place delete window');
  await p.select('[role=alertdialog] select', await S(s => s.budget.value.places.find(p => p.name === 'Biedronka').id));
  await clickText('[role=alertdialog] button', 'Delete & move'); await sleep(250);
  ok(await S((s, id) => !s.budget.value.places.some(p => p.id === id) && s.budget.value.items.filter(i => i.placeId === id).length === 0, lidl.id), 'Lidl deleted, items moved to Biedronka');
  // add a place with chosen groups
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('Add place')).click()); await sleep(150);
  await p.keyboard.type('Zara'); await p.keyboard.press('Enter'); await sleep(150); await p.keyboard.press('Escape');
  ok(await S(s => s.budget.value.places.find(p => p.name === 'Zara')?.groups.join() === 'expenses,bills,debt'), 'new place gets the ticked groups');

  // ---- Goals: add, target, delete used goal -> no goal
  await go('/settings/goals');
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('Add goal')).click()); await sleep(150);
  await p.keyboard.type('New laptop'); await p.keyboard.press('Enter'); await sleep(150); await p.keyboard.press('Escape');
  await clickText('button', 'Target for New laptop'); await sleep(150); await p.keyboard.type('5000'); await p.keyboard.press('Enter'); await sleep(150);
  ok(await S(s => s.budget.value.goals.find(g => g.name === 'New laptop')?.target === 500000), 'goal target saved');
  const hol = await S(s => { const g = s.budget.value.goals.find(g => g.name === 'Holidays 2027'); return { id: g.id, ...s.goalProgress(g.id), n: s.usage('goalId', g.id).items }; });
  ok((await p.evaluate(() => document.body.innerText.replace(/[\u00a0\u202f]/g, ' '))).includes('Saved 5 500 zł of 12 000 zł'), 'goal progress text shown');
  await clickText('button', 'Delete Holidays 2027'); await sleep(250);
  ok(await p.evaluate(() => { const s = document.querySelector('[role=alertdialog] select'); return s.options[s.selectedIndex].text === 'No goal'; }), '"No goal" preselected');
  const t2 = await totalsNow();
  await clickText('[role=alertdialog] button', 'Delete'); await sleep(250);
  ok(await S((s, id) => s.budget.value.items.every(i => i.goalId !== id), hol.id), 'items have no goal now');
  ok(JSON.stringify(t2) === JSON.stringify(await totalsNow()), 'sums unchanged after deleting a goal');

  // ---- Preferences: currency EUR shows on the Month page
  await go('/settings/preferences');
  await p.$eval('#cur-EUR', e => e.click()); await sleep(150);
  await go('/'); await sleep(200);
  ok((await p.$eval('section[aria-label="Month summary"]', e => e.innerText)).includes('€'), 'EUR shows in the tiles');
  await go('/settings/preferences'); await p.$eval('#cur-PLN', e => e.click()); await p.$eval('#theme-dark', e => e.click()); await sleep(150);
  ok(await p.evaluate(() => document.documentElement.classList.contains('dark')), 'default theme Dark applies at once');
  await p.$eval('#theme-light', e => e.click()); await sleep(100);

  // ---- Data: restore is off in the demo; back to own data, restore a backup
  await go('/settings/data');
  ok(await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('Choose file')).disabled), 'restore off in demo');
  const backup = await S(s => JSON.stringify(s.makeBackup()));
  fs.writeFileSync(require('os').tmpdir() + '/backup-test.json', backup);
  fs.writeFileSync(require('os').tmpdir() + '/not-backup.json', '{"hello":1}');
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Back to my data').click()); await sleep(300);
  await go('/settings/data');
  const input = await p.$('input[type=file]');
  await input.uploadFile(require('os').tmpdir() + '/not-backup.json'); await sleep(300);
  ok((await p.evaluate(() => document.body.innerText)).includes('isn’t a backup'), 'a wrong file is refused');
  await input.uploadFile(require('os').tmpdir() + '/backup-test.json'); await sleep(300);
  ok((await p.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText || '')).includes('It replaces all your current data (0 items)'), 'restore asks in a window');
  await clickText('[role=alertdialog] button', 'Restore'); await sleep(300);
  ok(await S(s => !s.demoMode.value && s.budget.value.items.length > 100 && s.budget.value.categories.some(c => c.name === 'Restaurants')), 'backup restored into own data');
  await sleep(300); console.log('LS keys', await p.evaluate(() => Object.keys(localStorage).join(',')), await S(s => s.budget.value.items.length + ' demo:' + s.demoMode.value));
  ok(await p.evaluate(() => (JSON.parse(localStorage.getItem('hbp-v2-budget:t')) || {items: []}).items.length > 100), 'restored data saved in the browser');

  // ---- Profile
  await go('/settings/profile');
  ok(await p.$eval('#profile-name', e => e.value) === 'Test' && await p.$eval('#profile-email', e => e.value) === 'test@example.com', 'profile starts with the login name and email');
  for (const id of ['#profile-name', '#profile-email']) await p.$eval(id, e => { e.value = ''; e.dispatchEvent(new Event('input')); });
  await p.type('#profile-name', 'Test Person'); await p.type('#profile-email', 'bad-email');
  await clickText('button', 'Save changes'); await sleep(150);
  ok((await p.evaluate(() => document.body.innerText)).includes('Check the email address.'), 'bad email refused');
  await p.$eval('#profile-email', e => { e.value = ''; e.dispatchEvent(new Event('input')); }); await p.type('#profile-email', 'test@example.com');
  await clickText('button', 'Save changes'); await sleep(150);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hbp-v2-profile:t')).name === 'Test Person'), 'profile saved');
  await p.type('#pw-current', 'x'); await p.type('#pw-new', 'short'); await p.type('#pw-repeat', 'short');
  await clickText('button', 'Change password'); await sleep(100);
  ok((await p.evaluate(() => document.body.innerText)).includes('doesn’t meet the rules'), 'weak password refused');
  await p.$eval('#pw-new', e => { e.value = ''; e.dispatchEvent(new Event('input')); }); await p.type('#pw-new', 'Better1!pass');
  await p.$eval('#pw-repeat', e => { e.value = ''; e.dispatchEvent(new Event('input')); }); await p.type('#pw-repeat', 'Better1!pass');
  await clickText('button', 'Change password'); await sleep(150);
  ok((await toast()).includes('Password changed'), 'password changed');
  await clickText('button', 'Delete account'); await sleep(250);
  await clickText('[role=alertdialog] button', 'Delete account'); await sleep(300);
  ok((await p.evaluate(() => location.pathname)) === '/login' && (await p.evaluate(() => document.body.innerText)).includes('Your account is deleted.'), 'delete account logs out with a notice');
  ok(await p.evaluate(() => !Object.keys(localStorage).some(k => k.endsWith(':t')) && !JSON.parse(localStorage.getItem('hbp-v2-accounts')).t && !localStorage.getItem('hbp-v2-session')), 'the account and its data are removed');

  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
  console.log(fails.length ? 'FAILED:\n' + fails.join('\n') : 'ALL PASSED');
  await b.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
