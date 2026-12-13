// Start window check (step 6b part 3). Dev server running. Run from a temporary folder with puppeteer-core:
//   node start.cjs <path to app/.env.test> [width] [height]   (test account A, made new again for each part)   (default 1440 900; also 390 844 for phones)
// After the first tour: the window shows over own data, texts, amount 0 and the currency list, a sum in the amount field, Save sets
// the currency and this month's start (Balance tile), never again (reload, Take the tour again). "Explore demo": the
// window waits until "Back to my data". × skips; a wrong sum isn't saved. Screenshots start-<n>-<width>.png here.
const puppeteer = require('puppeteer-core');
const { readEnv, logIn } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440), H = +(process.argv[4] || 900);
const PHONE = W < 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const norm = (s) => s.replace(/\s+/g, ' ');

(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H, hasTouch: PHONE, isMobile: PHONE });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const win = () => p.$('[data-start-window]');
  let uid = '';
  // the account's flags: this browser's copy and the server (both must say the same)
  const acc = () => p.evaluate(async (id) => {
    const here = JSON.parse(localStorage.getItem('hbp-v2-flags:' + id) || '{}');
    const { supabase } = await window.__mod('lib/supabase');
    const srv = (await supabase.from('profiles').select('start_done').maybeSingle()).data;
    return { id, startDone: here.startDone === true && srv?.start_done === true };
  }, uid);
  // each part: test account A as a new account (tour and start window not answered yet)
  const login = async () => { uid = await logIn(p, env, { first: true, storage: { 'hbp-v2-theme-now': 'light' } }); await sleep(300); };
  const clickText = (sel, text) => p.evaluate((sel, text) => [...document.querySelectorAll(sel)].find((b) => b.textContent.trim() === text).click(), sel, text);
  const setAmount = async (v) => {
    const f = '[data-start-window] input[inputmode=decimal]';
    await p.focus(f); await sleep(50);
    await p.$eval(f, (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.type(f, v);
  };

  // 1. tour skipped → the window over own empty month
  await login();
  ok(!!(await p.$('dialog[open]')) && !(await win()), 'during the tour: no start window');
  await p.keyboard.press('Escape'); await sleep(600);
  ok(!!(await win()), 'after the tour (skipped): the start window shows');
  const info = await p.evaluate(() => {
    const d = document.querySelector('[data-start-window]'); const r = d.getBoundingClientRect();
    return { text: d.innerText, l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight,
      options: [...(d.querySelector('select')?.options ?? [])].map((o) => o.value).join(), currency: d.querySelector('select')?.value, amount: d.querySelector('input[inputmode=decimal]')?.value,
      demo: document.body.innerText.includes('You’re viewing demo data'), focus: d.contains(document.activeElement) };
  });
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' });
  ok(info.text.includes('Let’s start your budget') && info.text.includes('How much money do you have today?') && info.text.includes(`${month} starts with this. You can change it later.`), 'texts as approved');
  ok(info.options === 'PLN,EUR,USD' && info.currency === 'PLN', `currency list PLN / EUR / USD, PLN chosen (${info.options})`);
  ok(/^0/.test(info.amount), `amount field starts with 0 (${info.amount})`);
  ok(!info.demo, 'own data under the window');
  ok(info.focus, 'focus inside the window');
  ok(info.l >= 15.5 && info.r <= info.vw - 15.5 && info.t >= 0 && info.b <= info.vh, `window inside the screen (${Math.round(info.l)}–${Math.round(info.r)} of ${info.vw})`);
  if (PHONE) ok(info.r - info.l >= info.vw - 33, 'phone: full width (16 px margins)');
  await p.screenshot({ path: `start-1-${W}.png` });

  // a click outside does nothing
  await p.mouse.click(5, info.vh - 5); await sleep(300);
  ok(!!(await win()), 'a click outside keeps the window');

  // a wrong sum is marked, not saved
  await setAmount('12+*'); await clickText('[data-start-window] button', 'Save'); await sleep(300);
  ok(!!(await win()) && (await p.evaluate(() => document.querySelector('[data-start-window] input[inputmode=decimal]').getAttribute('aria-invalid'))) === 'true', 'wrong sum: marked, window stays');

  // typing (owner, 7 Dec 2026): letters dropped, a space every three digits, also in sums; the cursor stays in place
  const f = '[data-start-window] input[inputmode=decimal]';
  const val = () => p.$eval(f, (e) => e.value);
  await setAmount('abc4250zł');
  ok(await val() === '4 250', `letters dropped, thousands grouped while typing (${await val()})`);
  await setAmount('4000+1250,5');
  ok(await val() === '4 000+1 250,5', `grouped inside a sum (${await val()})`);
  await setAmount('1000000');
  ok(await val() === '1 000 000', `millions (${await val()})`);
  await p.$eval(f, (e) => e.setSelectionRange(1, 1)); await p.keyboard.type('9');
  ok(await val() === '19 000 000' && (await p.$eval(f, (e) => e.selectionStart)) === 2, 'a digit typed in the middle: regrouped, cursor after it');
  await setAmount('12,3456');
  ok(await val() === '12,3456', 'decimals are not grouped');
  await p.$eval(f, (e) => { e.value = '2 500 zł'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await val() === '2 500', 'paste "2 500 zł": the sign dropped');

  // EUR + sum → Save
  await p.select('[data-start-window] select', 'EUR'); await setAmount('4000+250'); await p.keyboard.press('Tab'); await sleep(200);
  ok(norm(await p.$eval('[data-start-window] input[inputmode=decimal]', (e) => e.value)) === '4 250,00 €', 'the field shows the sum in the chosen currency');
  await p.screenshot({ path: `start-2-${W}.png` });
  await p.focus('[data-start-window] input[inputmode=decimal]'); await p.keyboard.press('Enter'); await sleep(500);
  ok(!(await win()), 'Enter saves and closes');
  const a1 = await acc();
  ok(a1.startDone === true, 'account marked startDone');
  const prefs1 = await p.evaluate(async () => ({ ...(await window.__mod('budget/store')).prefs }));
  ok(prefs1.currency === 'EUR', 'currency saved (EUR)');
  const tile = norm(await p.$eval('[data-tour=tile-balance]', (e) => e.innerText));
  ok(tile.includes('4 250 €'), `Balance tile shows the amount (${tile})`);
  await p.screenshot({ path: `start-3-${W}.png` });
  await p.reload(); await sleep(800);
  ok(!(await win()), 'reload: not asked again');
  await p.click('[data-tour=avatar]'); await sleep(300);
  await clickText('[role=menuitem]', 'Take the tour again'); await sleep(900);
  await p.keyboard.press('Escape'); await sleep(600);
  ok(!(await win()), 'Take the tour again: not asked again');

  // 2. "Explore demo": waits for own data; × = Skip
  await login();
  for (let i = 0; i < 11; i++) { const bs = await p.$$('dialog[open] section button'); await bs[bs.length - 1].click(); await sleep(450); }
  await clickText('dialog[open] button', 'Explore demo'); await sleep(600);
  ok(!(await win()) && (await p.evaluate(() => document.body.innerText.includes('You’re viewing demo data'))), 'Explore demo: no window over the demo');
  await clickText('button', 'Back to my data'); await sleep(600);
  ok(!!(await win()), 'Back to my data: the window shows');
  await p.click('[data-start-window] [data-slot=dialog-close]'); await sleep(500);
  const a2 = await acc();
  ok(!(await win()) && a2.startDone === true, '× skips and marks startDone');
  const prefs2 = await p.evaluate(async () => ({ ...(await window.__mod('budget/store')).prefs }));
  const budget2 = await p.evaluate(async () => JSON.parse(JSON.stringify((await window.__mod('budget/store')).budget.value)));
  ok((prefs2.currency ?? 'PLN') === 'PLN' && !Object.keys(budget2.openings ?? {}).length, 'skip saves nothing');

  // 3. Save with an empty amount: currency only
  await login();
  await p.keyboard.press('Escape'); await sleep(600);
  await p.select('[data-start-window] select', 'USD'); await setAmount(''); await clickText('[data-start-window] button', 'Save'); await sleep(500);
  const a3 = await acc();
  const budget3 = await p.evaluate(async () => JSON.parse(JSON.stringify((await window.__mod('budget/store')).budget.value)));
  ok(!(await win()) && !Object.keys(budget3.openings ?? {}).length, 'empty amount: saved without a start balance');

  ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fails ? `${fails} FAILED` : 'all passed');
  await b.close();
})();
