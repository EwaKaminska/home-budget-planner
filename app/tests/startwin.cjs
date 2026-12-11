// node startwin.cjs <path to app/.env.test> [width]. Start window (owner, 11 Dec 2026): amount field with 0 filled in + currency list; Save stores the amount in the chosen currency.
const puppeteer = require('puppeteer-core'); const { readEnv, logIn } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440), H = W < 640 ? 740 : 900;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: H });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  const fresh = async (theme) => {
    await logIn(p, env, { first: true, storage: { 'hbp-v2-theme-now': theme } });
    await p.keyboard.press('Escape'); await p.waitForSelector('[data-start-window]', { timeout: 5000 }); await wait(500);
  };
  const save = () => p.evaluate(() => [...document.querySelectorAll('[data-start-window] button')].find((x) => x.innerText.trim() === 'Save').click());
  // 1: look + EUR 5000
  await fresh('light');
  const inp = await p.$('[data-start-window] input');
  ok(/^0/.test(await inp.evaluate((e) => e.value)), 'amount field starts with 0');
  ok(!(await p.$('[data-start-window] [role=radio]')), 'no currency radios');
  ok(await p.evaluate(() => document.querySelector('[data-start-window] select')?.value === 'PLN'), 'currency list, PLN chosen');
  console.log('heights', await p.evaluate(() => [document.querySelector('[data-start-window] input').getBoundingClientRect().height, document.querySelector('[data-start-window] select').getBoundingClientRect().height, getComputedStyle(document.querySelector('[data-start-window] select')).height])); await p.screenshot({ path: `startwin-${W}-light.png` });
  await p.select('[data-start-window] select', 'EUR'); await wait(200);
  await inp.click({ clickCount: 3 }); await p.keyboard.press('Backspace'); await inp.type('5000');
  await save(); await wait(800);
  ok(!(await p.$('[data-start-window]')), 'window closed after Save');
  ok(await p.waitForFunction(() => /Balance now:\s*5.000[\s\S]{0,4}€/.test(document.body.innerText), { timeout: 6000 }).then(() => true, () => false), 'Balance now 5 000 €');
  // 2: Save with 0, dark
  await fresh('dark');
  await p.screenshot({ path: `startwin-${W}-dark.png` });
  await save(); await wait(800);
  ok(!(await p.$('[data-start-window]')), 'Save with 0 closes the window');
  ok(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('hbp-v2-budget:')).every((k) => !Object.keys(JSON.parse(localStorage.getItem(k)).openings || {}).length)), '0: no corrected opening stored');
  ok(errors.length === 0, 'no page errors ' + errors.join(' | ').slice(0, 200));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
