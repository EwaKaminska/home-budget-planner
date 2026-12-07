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
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('See an example')).click()); await sleep(300);
  // all months with anything, and planned totals per group in each
  const groupPlans = () => S(s => { const ms = new Set([...s.budget.value.items.map(i => i.date.slice(0,7)), ...Object.keys(s.budget.value.monthPlans)]); const o = {}; for (const m of [...ms].sort()) o[m] = ['expenses','bills','debt','savings'].map(g => s.groupPlan(m, g).value ?? 0).join(','); return o; });
  // pick a used, planned expenses category; give it a one-month change too, and the target a one-month change elsewhere
  const info = await S(s => {
    const cs = s.budget.value.categories.filter(c => c.group === 'expenses' && !c.other && !c.month);
    const c = cs.find(c => c.plan && s.usage('categoryId', c.id).items) ; const tg = cs.find(x => x !== c && x.plan);
    const months = Object.keys(s.budget.value.monthPlans).sort();
    const m1 = new Date().toISOString().slice(0,7);
    s.setMonthPlan(m1, { categoryId: c.id }, (c.plan || 0) + 5000);
    s.setMonthPlan('2026-03', { categoryId: tg.id }, 12345);
    s.setMonthPlan('2026-04', { categoryId: c.id }, null);
    return { id: c.id, name: c.name, plan: c.plan, tg: tg.id, tgName: tg.name, tgPlan: tg.plan };
  });
  console.log(info);
  const before = await groupPlans();
  await go('/settings/categories');
  await clickText('button', 'Delete ' + info.name); await sleep(300);
  const dlg = await p.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText);
  ok(dlg.includes('Also add its plan to that category (+'), 'checkbox shown: ' + JSON.stringify(dlg));
  ok(await p.evaluate(() => document.querySelector('[role=alertdialog] [role=checkbox]').getAttribute('data-state') === 'checked'), 'checked by default');
  await p.evaluate((v) => { const s = document.querySelector('[role=alertdialog] select'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, info.tg);
  await clickText('[role=alertdialog] button', 'Delete & move'); await sleep(300);
  const after = await groupPlans();
  const diff = Object.keys(before).filter(m => before[m] !== after[m]);
  ok(diff.length === 0, 'group plans unchanged in every month; diffs: ' + diff.map(m => m + ' ' + before[m] + ' -> ' + after[m]).join('; '));
  ok((await S((s, a) => s.categoryById(a.tg).plan, info)) === info.tgPlan + info.plan, 'target default = sum');
  // undo, then delete with the box unticked
  await S(s => s.undo()); await sleep(200);
  ok(JSON.stringify(await groupPlans()) === JSON.stringify(before), 'undo restores plans');
  await clickText('button', 'Delete ' + info.name); await sleep(300);
  await p.evaluate(() => document.querySelector('[role=alertdialog] [role=checkbox]').click()); await sleep(100);
  await clickText('[role=alertdialog] button', 'Delete & move'); await sleep(300);
  const r2 = await S((s, a) => { const m = new Date().toISOString().slice(0,7); const o = s.budget.value.categories.find(c => c.id === a.tg); return { def: o.plan, m: s.categoryPlan(m, o).value, cats: s.categoriesFor('expenses', m).reduce((x, c) => x + (s.categoryPlan(m, c).value ?? 0), 0) }; }, info);
  ok(r2.def === info.tgPlan && r2.m === info.tgPlan, 'unticked: target plan unchanged ' + JSON.stringify(r2));
  await S(s => s.undo()); await sleep(200);
  // plan only, no items: a new category with a plan
  await S(s => { const c = s.addCategory('expenses', 'Plan only'); s.setCategoryDefaultPlan(c.id, 7000); }); await sleep(200);
  const b3 = await groupPlans();
  await clickText('button', 'Delete Plan only'); await sleep(300);
  const dlg3 = await p.evaluate(() => document.querySelector('[role=alertdialog]')?.innerText);
  ok(dlg3 && dlg3.includes('Nothing uses “Plan only”, but it has a plan.') && dlg3.includes('Add its plan to') && !dlg3.includes('Also add'), 'plan-only window: ' + JSON.stringify(dlg3));
  await clickText('[role=alertdialog] button', 'Delete & move'); await sleep(300);
  ok(JSON.stringify(await groupPlans()) === JSON.stringify(b3), 'plan-only: group plans unchanged');
  console.log('toast:', await toast());
  // no plan, no items: deleted at once
  await S(s => s.addCategory('expenses', 'Nothing')); await sleep(200);
  await clickText('button', 'Delete Nothing'); await sleep(300);
  ok(!(await p.$('[role=alertdialog]')), 'unused, no plan: no window');
  console.log(fails.length ? 'FAILS:\n' + fails.join('\n') : 'ALL OK', errors.length ? errors : 'no console errors');
  await b.close();
})();
