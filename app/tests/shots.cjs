// Screenshots for the full checks: Log in, Month, Year and Settings › Profile with demo data, light and dark,
// at 1440, 1024, 768, 390 and 360 px; checks there is no sideways scroll and no console errors.
//   node shots.cjs <path to app/.env.test>   → shot-<page>-<width>-<theme>.png in this folder (test account A)
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, wait, URL } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
let fails = 0; const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); fails++; } };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const sideways = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 0.5);
  let n = 0;
  // logged out: Log in
  for (const theme of ['light', 'dark']) {
    await p.goto(URL + '/login'); await p.evaluate((th) => { localStorage.clear(); localStorage.setItem('hbp-v2-theme-now', th); }, theme);
    for (const w of [1440, 1024, 768, 390, 360]) {
      await p.setViewport({ width: w, height: w < 640 ? 800 : 900 }); await p.reload(); await wait(700);
      ok(!(await sideways()), `login ${w} ${theme}: no sideways scroll`);
      await p.screenshot({ path: `shot-login-${w}-${theme}.png` }); n++;
    }
  }
  await p.setViewport({ width: 1440, height: 900 });
  await logIn(p, env);
  for (const theme of ['light', 'dark']) {
    await p.evaluate((th) => localStorage.setItem('hbp-v2-theme-now', th), theme);
    for (const w of [1440, 1024, 768, 390, 360]) {
      await p.setViewport({ width: w, height: w < 640 ? 800 : 900 });
      for (const [name, path] of [['month', '/'], ['year', '/year'], ['profile', '/settings/profile']]) {
        await p.goto(URL + path); await wait(900);
        // demo data on Month and Year (it isn't kept over a reload)
        if (name !== 'profile') {
          await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.includes('See an example'))?.click());
          await wait(500);
        }
        ok(await p.evaluate((th) => document.documentElement.classList.contains('dark') === (th === 'dark'), theme), `${name} ${w}: ${theme} theme on`);
        ok(!(await sideways()), `${name} ${w} ${theme}: no sideways scroll`);
        await p.screenshot({ path: `shot-${name}-${w}-${theme}.png`, fullPage: name !== 'profile' }); n++;
      }
    }
  }
  ok(!errors.length, 'no console errors: ' + errors.join(' | ').slice(0, 300));
  await b.close();
  console.log(`${n} screenshots; ` + (fails ? `${fails} FAILED` : 'all passed'));
  process.exit(fails ? 1 : 0);
})();
