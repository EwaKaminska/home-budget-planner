// Year numbers check (step 6a part 3). Dev server running, demo data. Run from a temporary folder with puppeteer-core:
// Logs in a test account through the browser storage (login screens: tests/auth.cjs); its keys end with ':t'.
// node yearcheck.cjs   → prints {"problems":[]...} when all is fine. Checks: (1) each Year row = Month totals for two years;
// (2) opening future months turns the forecast into items, no number changes; (3) after the current month a planned group
// = max(plan, items), the current month = Month's forecast; (4) end of year = start + in − out. Also takes 2 screenshots.
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const MOD = `window.__mod = (n) => { const e = performance.getEntriesByType('resource').filter(r => r.name.includes('/src/' + n + '.ts')).sort((a,b)=>a.startTime-b.startTime)[0]; return import(e ? e.name : '/src/' + n + '.ts'); };`;
const clickText = (p, sel, text) => p.evaluate((sel, text) => [...document.querySelectorAll(sel)].find(b => b.innerText.trim().includes(text)).click(), sel, text);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 900 });
  p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && console.log('CONSOLE', m.text()));
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5173/');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('hbp-v2-prefs:t', JSON.stringify({ theme: 'light', currency: 'PLN', sectionView: {} })); localStorage.setItem('hbp-v2-accounts', JSON.stringify({ t: { id: 't', email: 'test@example.com', name: 'Test', tourSeen: true, startDone: true } })); localStorage.setItem('hbp-v2-session', 't'); });
  await p.reload(); await p.waitForSelector('button'); await p.evaluate(MOD);
  await clickText(p, 'button', 'See an example'); await sleep(300);
  const res = await p.evaluate(async () => {
    const s = await window.__mod('budget/store'); const y = await window.__mod('budget/year'); const d = await window.__mod('budget/dates');
    const problems = [];
    const nowY = +d.thisMonth().slice(0, 4);
    // (1) past/current year rows vs totals()
    for (const yr of [nowY - 1, nowY]) {
      const st = y.yearStats(yr);
      for (const r of st.months) {
        const tt = s.totals(r.month);
        for (const g of ['income', 'expenses', 'bills', 'debt']) if (r.groups[g].done + r.groups[g].open !== tt[g]) problems.push(`${r.month} ${g}`);
        if (r.groups.savings.done + r.groups.savings.open !== tt.deposits) problems.push(`${r.month} deposits`);
        if (r.month < d.thisMonth() && r.end !== tt.forecast) problems.push(`${r.month} end ${r.end} vs ${tt.forecast}`);
      }
    }
    // (2) forecast → entered
    const before = JSON.parse(JSON.stringify(y.yearStats(nowY + 1)));
    for (const m of ['01', '02', '03']) s.ensureMonth(`${nowY + 1}-${m}`);
    const after = JSON.parse(JSON.stringify(y.yearStats(nowY + 1)));
    before.months.forEach((r, i) => {
      const a = after.months[i];
      for (const g of ['income', 'expenses', 'bills', 'debt', 'savings']) {
        const tot = (x) => x.done + x.open + x.forecast + x.plan; const tb = tot(r.groups[g]), ta = tot(a.groups[g]);
        if (tb !== ta) problems.push(`${r.month} ${g} ${tb} -> ${ta}`);
      }
      if (r.end !== a.end) problems.push(`${r.month} end ${r.end} -> ${a.end}`);
    });
    // (3) plan rule: after this month, a group with a plan totals max(plan, items); this month has no plan part
    const nowM = d.thisMonth();
    for (const r of after.months) for (const g of ['expenses', 'bills', 'debt', 'savings']) {
      const p = r.groups[g], items = p.done + p.open + p.forecast, plan = s.groupPlan(r.month, g).value ?? 0;
      const want = r.month > nowM ? Math.max(plan, items) : items;
      if (items + p.plan !== want) problems.push(`${r.month} ${g} plan ${items + p.plan} vs ${want}`);
    }
    const cur = y.yearStats(nowY).months.find((r) => r.month === nowM);
    if (cur.end !== s.totals(nowM).forecast) problems.push(`current month end ${cur.end} vs Month ${s.totals(nowM).forecast}`);
    // (4) end of year = start + all in − all out
    const st = y.yearStats(nowY + 1); const T = (x) => x.done + x.open + x.forecast + x.plan;
    const flow = T(st.groups.income) + T(st.withdrawals) - ['expenses','bills','debt','savings'].reduce((a, g) => a + T(st.groups[g]), 0);
    if (st.start + flow !== st.end) problems.push(`year flow ${st.start}+${flow} vs ${st.end}`);
    const jan = after.months[0];
    return { problems, end: [before.end, after.end], jan: after.months[0].groups.expenses, insights: y.yearStats(nowY).insights };
  });
  console.log(JSON.stringify(res));
  await clickText(p, 'nav a', 'Year'); await sleep(400);
  await p.evaluate(() => document.querySelector('table').scrollIntoView()); await sleep(200);
  await p.screenshot({ path: 'table-390-light.png' });
  await p.setViewport({ width: 1440, height: 900 }); await sleep(300);
  await p.evaluate(() => document.querySelector('table').scrollIntoView()); await sleep(200);
  await p.screenshot({ path: 'table-1440.png' });
  await b.close();
})();
