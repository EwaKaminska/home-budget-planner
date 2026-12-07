// Numbers audit: compares what the screen shows with sums computed here, straight from the raw items.
// Logs in a test account through the browser storage (login screens: tests/auth.cjs); its keys end with ':t'.
const puppeteer = require('puppeteer-core');
const W = +(process.argv[2] || 1440);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const num = (s) => { // "1 234,56" / "−12" -> cents
  if (s == null) return null;
  const m = /(−|-)?\s*(\d[\d\s  ]*(?:,\d{1,2})?)/.exec(s); if (!m) return null;
  const v = Math.round(parseFloat(m[2].replace(/[\s  ]/g, '').replace(',', '.')) * 100);
  return m[1] ? -v : v;
};
const MOD = `window.__mod = (n) => { const e = performance.getEntriesByType('resource').filter(r => r.name.includes('/src/' + n + '.ts')).sort((a,b)=>a.startTime-b.startTime)[0]; return import(e ? e.name : '/src/' + n + '.ts'); };`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  p.on('console', m => m.type() === 'error' || m.type() === 'warning' ? console.log('CONSOLE', m.type(), m.text()) : 0);
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5173/'); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('hbp-v2-accounts', JSON.stringify({ t: { id: 't', email: 'test@example.com', name: 'Test', tourSeen: true, startDone: true } })); localStorage.setItem('hbp-v2-session', 't'); }); await p.reload();
  await p.waitForSelector('button');
  await p.evaluate(MOD);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText.includes('See an example')).click());
  await sleep(400);
  if (process.env.SCENARIO === 'unpaid') console.log(await p.evaluate(async () => {
    const s = await window.__mod('budget/store'); const d = await window.__mod('budget/dates');
    const prev = d.addMonths(d.thisMonth(), -1), prev2 = d.addMonths(d.thisMonth(), -2);
    const its = s.budget.value.items.filter(i => i.group === 'bills' && (i.date.startsWith(prev) || i.date.startsWith(prev2))).slice(0, 3);
    its.forEach(i => i.done = false);
    const inc = s.budget.value.items.find(i => i.group === 'income' && i.date.startsWith(prev)); inc.done = false;
    s.setOpening(prev2, 123456);
    return 'unpaid: ' + its.map(i => i.date + ' ' + i.title).join(', ') + ' + income ' + inc.title;
  }));
  const problems = [];
  const check = (month, what, shown, expected, tol = 0) => {
    if (shown === null || shown === undefined || Math.abs(shown - expected) > tol) problems.push(`${month} ${what}: shown ${shown}, expected ${expected}`);
  };
  const moves = ['Next month','Next month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month','Previous month'];
  for (let step = 0; step < moves.length; step++) {
    // expected values from raw data
    const exp = await p.evaluate(async () => {
      const s = await window.__mod('budget/store');
      const d = await window.__mod('budget/dates');
      const B = s.budget.value;
      const monthEl = document.querySelector('main');
      const nowM = d.thisMonth(), today = d.today();
      // which month is open: read from the month picker selects
      const sels = [...document.querySelectorAll('main select')];
      const mm = sels[0].value, yy = sels[1].value;
      const month = `${yy}-${String(+mm + (sels[0].options[0].value === '0' ? 1 : 0)).padStart(2, '0')}`;
      const mOf = (x) => x.slice(0, 7);
      const done = (i) => (i.group === 'savings' ? i.date <= today : i.done);
      const net = (m) => B.items.filter(i => mOf(i.date) === m).reduce((a, i) => a + ((i.group === 'income' || (i.group === 'savings' && i.direction === 'withdrawal')) ? i.amount : -i.amount), 0);
      // opening: independent carry-over
      const openings = B.openings || {};
      const months = [...new Set([...B.items.map(i => mOf(i.date)), ...Object.keys(openings)])].filter(m => m < month).sort();
      let carried = 0;
      if (months.length) { let m = months[0]; while (m < month) { carried = (openings[m] ?? carried) + net(m); m = d.addMonths(m, 1); } }
      const opening = openings[month] ?? carried;
      const items = B.items.filter(i => mOf(i.date) === month);
      const g = {};
      for (const k of ['income', 'expenses', 'bills', 'debt']) {
        const it = items.filter(i => i.group === k);
        g[k] = { paid: it.filter(done).reduce((a, i) => a + i.amount, 0), total: it.reduce((a, i) => a + i.amount, 0) };
      }
      const sv = items.filter(i => i.group === 'savings');
      const dep = sv.filter(i => i.direction !== 'withdrawal'), wd = sv.filter(i => i.direction === 'withdrawal');
      g.savings = { paid: dep.filter(done).reduce((a, i) => a + i.amount, 0), total: dep.reduce((a, i) => a + i.amount, 0), wdDone: wd.filter(done).reduce((a, i) => a + i.amount, 0), wdAll: wd.reduce((a, i) => a + i.amount, 0) };
      const signed = (i) => ((i.group === 'income' || (i.group === 'savings' && i.direction === 'withdrawal')) ? i.amount : -i.amount);
      const balanceNow = opening + items.filter(done).reduce((a, i) => a + signed(i), 0);
      const forecast = opening + items.reduce((a, i) => a + signed(i), 0);
      const open = (i) => ['expenses', 'bills', 'debt'].includes(i.group) && !i.done;
      const stp = items.filter(open).reduce((a, i) => a + i.amount, 0);
      // plans
      const mp = B.monthPlans[month] || {};
      const catPlan = (c) => (mp.categories && c.id in mp.categories ? mp.categories[c.id] ?? undefined : c.plan);
      const cats = (grp) => B.categories.filter(c => c.group === grp && (!c.month || c.month === month));
      const gPlan = (grp) => {
        if (mp.groups && grp in mp.groups) return mp.groups[grp] ?? undefined;
        if (B.plans.groups[grp] !== undefined) return B.plans.groups[grp];
        const sum = cats(grp).reduce((a, c) => a + (catPlan(c) ?? 0), 0); return sum || undefined;
      };
      const plans = {}; for (const k of ['expenses', 'bills', 'debt', 'savings']) plans[k] = gPlan(k);
      const catTotals = {};
      for (const k of ['expenses', 'bills', 'debt', 'savings']) {
        catTotals[k] = {};
        for (const c of cats(k)) {
          const used = items.filter(i => i.categoryId === c.id && !(i.group === 'savings' && i.direction === 'withdrawal')).reduce((a, i) => a + i.amount, 0);
          const pl = catPlan(c);
          if (used || (pl ?? 0) > 0) catTotals[k][c.name] = { used, plan: pl };
        }
      }
      const orphan = items.filter(i => !B.categories.some(c => c.id === i.categoryId)).length;
      return { month, isNow: month === nowM, isPast: month < nowM, opening, balanceNow, forecast, g, stp, plans, catTotals, orphan, count: items.length };
    });
    const M = exp.month;
    if (!exp.count) { console.log('empty', M); await p.evaluate((w) => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === w).click(), moves[step]); await sleep(250); continue; }
    if (exp.orphan) problems.push(`${M}: ${exp.orphan} items with a missing category`);
    // tiles
    // the warning's screen-reader line (savings used for everyday spending) isn't a number: skip it
    const tiles = await p.$$eval('section[aria-label="Month summary"] button', bs => bs.map(b => b.innerText.split('\n').filter((l) => l && !/everyday spending/.test(l))));
    const bal = tiles[0];
    check(M, 'Balance tile now', num(bal[2]), exp.balanceNow);
    check(M, 'Balance tile forecast', Math.abs(num(bal[bal.length - 1])), Math.abs(exp.forecast));
    const names = ['Income', 'Expenses', 'Bills', 'Debt', 'Savings'];
    for (let k = 0; k < 5; k++) {
      const tl = tiles[k + 1]; const key = names[k].toLowerCase();
      const big = tl[0] === names[k] && tl[1] === 'Plan:' ? tl[3] : tl[1];
      check(M, `${names[k]} tile big`, num(big), exp.g[key].paid);
      // popover
      await p.evaluate((n) => document.querySelector(`button[aria-label="${n}: details"]`).click(), names[k]); await sleep(150);
      const pop = await p.$eval('[role=dialog]', d => d.innerText.split('\n').filter(Boolean));
      const val = (label) => { const i = pop.indexOf(label); return i < 0 ? undefined : num(pop[i + 1]); };
      const doneW = key === 'income' ? 'Received' : key === 'savings' ? 'Deposited' : 'Paid';
      const openW = key === 'income' ? 'Expected' : key === 'savings' ? 'Scheduled' : 'To pay';
      check(M, `${names[k]} popover ${doneW}`, val(doneW), exp.g[key].paid);
      check(M, `${names[k]} popover ${openW}`, val(openW), exp.g[key].total - exp.g[key].paid);
      check(M, `${names[k]} popover Total`, val('Total'), exp.g[key].total);
      if (key !== 'income') {
        const pl = exp.plans[key];
        if (pl) { check(M, `${names[k]} popover Plan`, val('Plan'), pl);
          if (key === 'savings') check(M, 'Savings Left to save', val('Left to save'), Math.max(0, pl - exp.g[key].total));
          else if (exp.g[key].total > pl) check(M, `${names[k]} Over plan`, val('Over plan'), exp.g[key].total - pl);
          else check(M, `${names[k]} Left in plan`, val('Left in plan'), pl - exp.g[key].total);
        } else if (val('Plan') !== undefined) problems.push(`${M} ${names[k]}: popover shows a plan but none is set`);
      }
      if (key === 'savings' && exp.g.savings.wdDone) check(M, 'Savings popover Withdrawn', val('Withdrawn'), exp.g.savings.wdDone);
      await p.keyboard.press('Escape'); await sleep(100);
    }
    // balance popover
    await p.evaluate(() => document.querySelector('button[aria-label="Balance: details"]').click()); await sleep(150);
    const bp = await p.$eval('[role=dialog]', d => d.innerText.split('\n').filter(Boolean));
    const bv = (label) => { const i = bp.indexOf(label); return i < 0 ? undefined : num(bp[i + 1]); };
    check(M, 'Balance popover opening', bv('Opening balance'), exp.opening);
    check(M, 'Balance popover came in', bv('Came in'), exp.g.income.paid + exp.g.savings.wdDone);
    check(M, 'Balance popover went out', -bv('Went out'), exp.g.expenses.paid + exp.g.bills.paid + exp.g.debt.paid + exp.g.savings.paid);
    check(M, 'Balance popover now', bv('Balance now'), exp.balanceNow);
    check(M, 'Balance popover forecast', bv('Forecast end of month'), exp.forecast);
    await p.keyboard.press('Escape'); await sleep(100);
    // section totals (Items view)
    await p.evaluate(async () => { const s = await window.__mod('budget/store'); s.prefs.sectionView = {}; s.prefs.chartNow = 'structure'; s.prefs.structureScope = 'total'; });
    await sleep(150);
    for (const n of names) {
      const t = await p.$eval(`section[aria-labelledby="sec-${n.toLowerCase()}"] header`, h => h.innerText);
      const key = n.toLowerCase();
      const e = key === 'savings' ? exp.g.savings.total - exp.g.savings.wdAll : exp.g[key].total;
      check(M, `${n} section Total`, num(t.split('\n').pop()), e);
    }
    // categories view
    await p.evaluate(async () => { const s = await window.__mod('budget/store'); s.prefs.sectionView = { expenses: 'categories', bills: 'categories', debt: 'categories', savings: 'categories' }; });
    await sleep(200);
    for (const n of ['Expenses', 'Bills', 'Debt', 'Savings']) {
      const key = n.toLowerCase();
      const r = await p.evaluate((key) => {
        const sec = document.querySelector(`section[aria-labelledby="sec-${key}"]`);
        const rows = [...sec.querySelectorAll('[role=table] [role=row]')].slice(1).map(r => [...r.querySelectorAll('[role=cell]')].map(c => c.innerText.trim()));
        return { head: sec.querySelector('header').innerText, rows };
      }, key);
      const tot = r.rows.reduce((a, row) => a + num(row[2]), 0);
      check(M, `${n} Categories rows sum`, tot, exp.g[key].total);
      check(M, `${n} Categories header Total`, num(r.head.split('\n').filter(l => /\d/.test(l))[0]), exp.g[key].total);
      const ex = exp.catTotals[key];
      for (const row of r.rows) {
        const e = ex[row[0]]; if (!e) { problems.push(`${M} ${n}: row ${row[0]} shown but not expected`); continue; }
        check(M, `${n}/${row[0]} Total`, num(row[2]), e.used);
        if (e.plan) { check(M, `${n}/${row[0]} Plan`, num(row[3]), e.plan);
          const left = key === 'savings' ? Math.max(0, e.plan - e.used) : e.plan - e.used;
          check(M, `${n}/${row[0]} Left`, num(row[4]), left); }
      }
      if (r.rows.length !== Object.keys(ex).length) problems.push(`${M} ${n}: ${r.rows.length} category rows, expected ${Object.keys(ex).length}`);
    }
    await p.evaluate(async () => { const s = await window.__mod('budget/store'); s.prefs.sectionView = {}; });
    // still to pay
    const stp = await p.$eval('section[aria-labelledby="to-pay-title"]', s => s.innerText.split('\n').filter(Boolean)[1]);
    check(M, 'Still to pay', num(stp), exp.stp);
    // donut legend, Total and Paid
    for (const scope of ['total', 'paid']) {
      await p.evaluate(async (scope) => { const s = await window.__mod('budget/store'); s.prefs.structureScope = scope; }, scope); await sleep(120);
      const leg = await p.evaluate(() => [...document.querySelectorAll('main li')].filter(li => li.querySelector('.rounded-full.size-2')).map(li => li.innerText.split('\n').filter(Boolean)));
      const f = scope === 'total' ? 'total' : 'paid';
      const want = { Expenses: exp.g.expenses[f], Bills: exp.g.bills[f], Debt: exp.g.debt[f], Savings: exp.g.savings[f] };
      const sum = Object.values(want).reduce((a, b) => a + b, 0);
      if (!sum) continue;
      let pctSum = 0;
      for (const l of leg) { check(M, `Donut ${scope} ${l[0]}`, num(l[1]), want[l[0]], 50); pctSum += l[2] === '<1%' ? 0 : parseInt(l[2]); }
      if (Math.abs(pctSum - 100) > 2) problems.push(`${M} Donut ${scope} percents add up to ${pctSum}`);
    }
    // balance chart
    await p.evaluate(async () => { const s = await window.__mod('budget/store'); s.prefs.chartNow = 'balance'; }); await sleep(150);
    const bc = await p.evaluate(() => { const svg = document.querySelector('main svg[aria-label^="Balance through"]'); const lab = svg.parentElement.lastElementChild.innerText; const dots = [...svg.querySelectorAll('circle')].map(c => +c.getAttribute('cy')); const paths = [...svg.querySelectorAll('path')].map(p => p.getAttribute('d')); return { lab, dots, paths }; });
    const parts = bc.lab.split('\n').join(' ');
    const mStart = /Start ([^A-Z]+)/.exec(parts), mEnd = /End of month ([^A-Z]+)/.exec(parts), mToday = /Today ([^A-Z]+)/.exec(parts);
    check(M, 'Balance chart Start', num(mStart[1]), exp.opening, 50);
    check(M, 'Balance chart End', num(mEnd[1]), exp.forecast, 50);
    if (exp.isNow) check(M, 'Balance chart Today', num(mToday[1]), exp.balanceNow, 50);
    // the line's last point should sit where the end dot is
    const last = (d) => { const m = /([\d.]+),([\d.]+)$/.exec(d || ''); return m ? +m[2] : null; };
    const lineEnd = last(bc.paths[bc.paths.length - 1]);
    const endDot = bc.dots[bc.dots.length - 1];
    if (lineEnd !== null && Math.abs(lineEnd - endDot) > 0.5) problems.push(`${M} Balance chart: the line ends at y=${lineEnd} but the end dot is at y=${endDot}`);
    await p.evaluate(async () => { const s = await window.__mod('budget/store'); s.prefs.chartNow = 'structure'; });
    console.log(`checked ${M} (${exp.count} items)`);
    await p.evaluate((w) => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === w).click(), moves[step]); await sleep(250);
  }
  console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'ALL OK');
  await b.close();
})();
