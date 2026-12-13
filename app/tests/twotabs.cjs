// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Two tabs of one account (the email link opens a new tab, the old one stays open): tour only in the login tab,
// start window saved in one tab closes in the other, the start balance stays and shows in both.
// node twotabs.cjs <path to app/.env.test> [width]   (test account A, made new again first)
const puppeteer = require('puppeteer-core'); const { readEnv, logIn } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const has5000 = (p) => p.waitForFunction(() => /Balance now:\s*5.000/.test(document.body.innerText), { timeout: 6000 }).then(() => true, async () => { console.log('SEEN:', JSON.stringify((await p.evaluate(() => document.body.innerText)).match(/Balance now:[^\n]*\n[^\n]*/)?.[0])); return false; });
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const errors = [];
  let n = 0; const page = async () => { const p = await b.newPage(); const name = ['OLD', 'LINK'][n++];
    await p.evaluateOnNewDocument(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('hbp-v2-budget:')) console.log('WRITE budget openings=' + JSON.stringify(JSON.parse(v).openings) + ' ' + (new Error().stack.split('\n').slice(2, 5).map((x) => x.trim().replace(/http:\/\/localhost:5173/g, '')).join(' < '))); return set.call(this, k, v); }; window.addEventListener('storage', (e) => e.key && e.key.startsWith('hbp-v2-budget:') && console.log('EVENT budget')); });
    p.on('console', (m) => m.text().startsWith('WRITE') || m.text().startsWith('EVENT') ? console.log(name, m.text().slice(0, 300)) : 0); await p.setViewport({ width: 1440, height: 900 }); p.on('pageerror', (e) => errors.push(String(e))); return p; };
  // make A a new account again (tour and start window not answered), then start from an empty browser
  { const p0 = await b.newPage(); await logIn(p0, env);
    const r = await p0.evaluate(async () => { const { supabase } = await window.__mod('lib/supabase'); const { data } = await supabase.auth.getSession();
      const x = await supabase.from('profiles').update({ tour_seen: false, start_done: false }).eq('id', data.session.user.id);
      const a = await window.__mod('budget/account'); await a.logOut(); return x.error?.message || 'ok'; });
    if (r !== 'ok') throw new Error('could not reset the flags'); await p0.close(); }
  const old = await page();
  await old.goto(APP + '/login'); await old.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await old.goto(APP + '/check-email'); await wait(1000);
  const tab = await page();
  await tab.goto(APP + '/login'); await wait(1000);
  await tab.type('#email', env.TEST_A_EMAIL); await tab.type('#password', env.TEST_A_PASSWORD); await tab.click('form button[type=submit]');
  await tab.waitForFunction(() => location.pathname === '/', { timeout: 10000 }); await wait(2500);
  ok(await tab.evaluate(() => document.body.innerText.includes('Skip tour')), 'tour in the login tab');
  ok(!(await old.evaluate(() => document.body.innerText.includes('Skip tour'))), 'no tour in the other tab');
  await tab.bringToFront(); await tab.keyboard.press('Escape'); await wait(1000);
  ok(!!(await tab.$('[data-start-window]')), 'start window in the login tab');
  const inp = await tab.$('[data-start-window] input:not([type=radio])'); await inp.click({ clickCount: 3 }); await tab.keyboard.press('Backspace'); await inp.type('5000');
  await tab.evaluate(() => [...document.querySelectorAll('[data-start-window] button')].find((x) => x.innerText.trim() === 'Save').click()); await wait(1500);
  ok(await has5000(tab), 'login tab: Balance 5 000');
  await old.bringToFront(); await wait(1000);
  ok(!(await old.$('[data-start-window]')), 'other tab: no start window');
  ok(await has5000(old), 'other tab: Balance 5 000 too');
  await old.reload(); await wait(2500); ok(await has5000(old), 'other tab after reload: 5 000');
  await tab.bringToFront(); await tab.reload(); await wait(2500); ok(await has5000(tab), 'login tab after reload: 5 000'); await tab.screenshot({ path: 'link-after.png' }); console.log(JSON.stringify(await tab.evaluate(() => document.body.innerText.slice(0, 300))));
  ok(!(await tab.$('[data-start-window]')), 'start window never again');
  ok(errors.length === 0, 'no page errors ' + errors.join(' | ').slice(0, 200));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
