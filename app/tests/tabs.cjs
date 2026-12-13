// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Settings tabs on phones: one row, scrolls sideways, the open tab in view. node tabs.cjs <path to app/.env.test>
const puppeteer = require('puppeteer-core'); const { readEnv, logIn } = require('./_login.cjs'); const env = readEnv(process.argv[2]); const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 800, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await logIn(p, env);
  for (const tab of ['profile', 'data']) {
    await p.goto(APP + '/settings/' + tab); await sleep(700);
    const r = await p.evaluate(() => { const l = document.querySelector('[role=tablist]'); const s = l.parentElement; const a = l.querySelector('[data-state=active]').getBoundingClientRect(); return { rows: new Set([...l.children].map(c => Math.round(c.getBoundingClientRect().top))).size, scroll: s.scrollLeft, max: s.scrollWidth - s.clientWidth, activeVisible: a.left >= 0 && a.right <= innerWidth, pageX: document.documentElement.scrollWidth <= innerWidth, mask: s.style.maskImage }; });
    console.log(tab, JSON.stringify(r));
    await p.screenshot({ path: require('os').tmpdir() + `/tabs-${tab}.png`, clip: { x: 0, y: 0, width: 390, height: 200 } });
  }
  await p.setViewport({ width: 1440, height: 800 }); await sleep(300);
  console.log('desktop', await p.evaluate(() => { const s = document.querySelector('[role=tablist]').parentElement; return s.scrollWidth - s.clientWidth; }), errs);
  await b.close();
})();
