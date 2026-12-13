// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Login screens on the server (step 9). Dev server running. Run from a temporary folder with puppeteer-core:
//   node auth.cjs <path to app/.env.test> [width]   (default 1440; also 390 for phones). Screenshots auth-<n>-<width>.png here.
// No email is ever sent: Create account and Reset are checked only up to their own field checks.
// Wrong password, Log out, reload, expired link: tests/login.cjs; restore screen: tests/restore.cjs; two tabs: tests/twotabs.cjs.
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, MOD, english } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: 900 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // a 400 from the deliberate wrong password is expected
  p.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && errors.push(m.text()));
  const sent = [];
  p.on('request', (r) => /\/auth\/v1\/(signup|recover|otp|resend)/.test(r.url()) && sent.push(r.url()));
  const text = () => p.evaluate(() => document.body.innerText);
  const h1 = () => p.$eval('h1', (e) => e.textContent.trim());
  const clickText = async (t, sel = 'button') => {
    const ok = await p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((n) => n.textContent.trim() === t); e?.click(); return !!e; }, t, sel);
    if (!ok) throw new Error('no ' + sel + ' "' + t + '"');
  };
  const type = async (id, v) => {
    await p.$eval('#' + id, (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.type('#' + id, v);
  };
  const submit = async () => { await p.click('form button[type=submit]'); await sleep(500); };
  const shot = (n) => p.screenshot({ path: `auth-${n}-${W}.png` });
  const dark = () => p.evaluate(() => document.documentElement.classList.contains('dark'));
  const themeButton = () => p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /theme/i.test(x.textContent))?.click());
  const logOut = async () => {
    await p.click('[data-tour=avatar]'); await sleep(300);
    await clickText('Log out', '[role=menuitem]');
    await p.waitForFunction(() => location.pathname === '/login', { timeout: 10000 }); await sleep(500);
  };

  await p.goto(APP + '/login');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hbp-v2-theme-now', 'light'); });
  await p.goto(APP + '/year'); await sleep(1200);
  ok(new URL(p.url()).pathname === '/login', 'logged out: /year opens /login');
  ok(await h1() === 'Log in', 'Log in heading');
  await shot('login');

  // field checks (in the browser, nothing sent)
  await submit();
  let t = await text();
  ok(t.includes('Enter your email address.') && t.includes('Enter your password.'), 'empty form: field errors');
  await type('email', 'not-an-email'); await type('password', 'x'); await submit();
  ok((await text()).includes('Enter a full email address, like name@example.com.'), 'bad email: field error');
  await type('email', env.TEST_A_EMAIL); await type('password', 'Wrong-pass1!');
  await p.click('form button[type=submit]'); await p.waitForSelector('[role=alert]', { timeout: 10000 });
  ok((await text()).includes('That email and password don’t match'), 'wrong password: message from the server');

  // Create account: screen, hints and checks; never sent
  await clickText('Create an account'); await sleep(300);
  ok(await h1() === 'Create your account' && new URL(p.url()).pathname === '/register', 'Create account screen');
  await submit();
  ok((await text()).includes('Enter your name.'), 'empty name: field error');
  await type('name', 'Test'); await type('email', 'test@example.com'); await type('password', 'abc');
  t = await text();
  ok(['8 characters', '1 lowercase letter', '1 uppercase letter', '1 number', '1 symbol (e.g. ! ? #)'].every((r) => t.includes(r)), '5 password hints');
  await submit();
  ok((await text()).includes('Your password needs at least'), 'weak password: message, not sent');
  await shot('register');
  await p.goBack(); await sleep(400);
  ok(await h1() === 'Log in', 'browser Back returns to Log in');

  // Reset: screen and check; never sent
  await clickText('Forgot password?'); await sleep(300);
  ok(await h1() === 'Reset your password' && new URL(p.url()).pathname === '/forgot', 'Reset your password screen');
  await type('email', 'nope'); await submit();
  ok((await text()).includes('Enter a full email address'), 'reset: bad email refused');
  await shot('forgot');
  await p.goto(APP + '/login'); await sleep(800);

  // theme: one choice for this browser, login screens and app in step (owner, 7 Dec 2026)
  const before = await dark();
  await themeButton(); await sleep(200);
  const onLogin = await dark();
  ok(before !== onLogin, 'theme button works on Log in');
  await shot('login-theme');
  ok(sent.length === 0, 'no email request sent so far');

  // account A: menu shows name and email; theme stays; Log out
  const idA = await logIn(p, env, { storage: { 'hbp-v2-theme-now': onLogin ? 'dark' : 'light' } });
  ok(await dark() === onLogin, 'theme from the login screen stays after login');
  await p.click('[data-tour=avatar]'); await sleep(300);
  t = await p.evaluate(() => document.querySelector('[role=menu]')?.innerText || '');
  ok(t.includes(env.TEST_A_EMAIL), 'account menu shows the login email');
  await p.keyboard.press('Escape'); await sleep(200);
  await themeButton(); await sleep(200);
  const inApp = await dark();
  ok(inApp !== onLogin, 'theme button inside the app');
  // an item in A's own budget (this browser, until step 12)
  await p.evaluate(MOD);
  await p.evaluate(async () => {
    const s = await window.__mod('budget/store');
    const cat = s.budget.value.categories.find((c) => c.group === 'expenses');
    const place = s.budget.value.places[0];
    s.addItem({ group: 'expenses', title: 'Only in A', categoryId: cat.id, placeId: place.id, amount: 1000, date: new Date().toISOString().slice(0, 10), done: false });
  });
  await sleep(500);
  await p.reload(); await sleep(1500);
  ok(await dark() === inApp, 'theme kept after reload');
  ok((await text()).includes('Only in A'), 'A’s item kept after reload');
  await logOut();
  ok((await text()).includes('You’re logged out.'), 'Log out: Log in with the notice');
  ok(await dark() === inApp, 'theme kept after Log out');

  // account B in the same browser: its own budget, same theme
  await p.evaluate(MOD);
  for (const [sel, v] of [['#email', env.TEST_B_EMAIL], ['#password', env.TEST_B_PASSWORD]]) await type(sel.slice(1), v);
  await p.click('form button[type=submit]');
  await p.waitForFunction(() => location.pathname === '/', { timeout: 15000 }); await sleep(1500);
  await english(p);
  for (let i = 0; i < 2; i++) if (await p.evaluate(() => !!document.querySelector('dialog[open], [data-start-window]'))) { await p.keyboard.press('Escape'); await sleep(700); }
  ok(await dark() === inApp, 'another account opens in the same theme');
  ok(!(await text()).includes('Only in A'), 'B doesn’t see A’s item');
  const idB = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sb-')))).user.id);
  ok(idB !== idA && await p.evaluate(() => !Object.keys(localStorage).some((k) => /^hbp-v2-(budget|prefs|profile):/.test(k))), 'budgets are not kept in this browser (on the server since step 12)');
  await shot('app-b');
  await logOut();

  ok(sent.length === 0, 'no email request sent');
  ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fails ? `${fails} FAILED` : 'all passed');
  await b.close();
  process.exit(fails ? 1 : 0);
})();
