// Login screens click-through (step 6b part 1). Dev server running. Run from a temporary folder with puppeteer-core:
//   node auth.cjs [width]   (default 1440; also 390 for phones). Screenshots go to that folder.
const puppeteer = require('puppeteer-core');
const W = +(process.argv[2] || 1440);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: 900 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const text = () => p.evaluate(() => document.body.innerText);
  const h1 = () => p.$eval('h1', (e) => e.textContent.trim());
  const clickText = async (t, sel = 'button') => {
    const els = await p.$$(sel);
    for (const e of els) if ((await e.evaluate((n) => n.textContent.trim())) === t) return e.click();
    throw new Error('no ' + sel + ' "' + t + '"');
  };
  const type = async (id, v) => { await p.$eval('#' + id, (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.type('#' + id, v); };
  const submit = async () => { await p.click('form button[type=submit]'); await sleep(800); };
  const shot = (n) => p.screenshot({ path: `auth-${n}-${W}.png` });
  // a new account gets the tour (tests/tour.cjs); close it before using the page
  // then the start window (step 6b part 3): Esc = Skip
  const closeTour = async () => {
    await sleep(900); if (await p.$('dialog[open]')) { await p.keyboard.press('Escape'); await sleep(400); }
    if (await p.$('[data-start-window]')) { await p.keyboard.press('Escape'); await sleep(400); }
  };

  // an old (step 6a) budget in the browser, to check it goes to the first account
  await p.goto('http://localhost:5173/');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hbp-v2-budget', JSON.stringify({ version: 2, categories: [], places: [{ id: 'o', name: 'Other', groups: ['income', 'expenses', 'bills', 'debt', 'savings'], other: true }], goals: [], items: [{ id: 'x', group: 'expenses', title: 'Old item', amount: 1000, date: '2026-12-01', done: false }], rules: [], plans: { groups: {} }, monthPlans: {} })); });
  await p.goto('http://localhost:5173/year');
  await sleep(400);
  ok(new URL(p.url()).pathname === '/login', 'logged out: /year opens /login');
  ok(await h1() === 'Log in', 'Log in heading');
  await shot('login');

  // empty form → field errors
  await submit();
  let t = await text();
  ok(t.includes('Enter your email address.') && t.includes('Enter your password.'), 'empty form shows field errors');
  // test addresses
  await type('email', 'wrong@example.com'); await type('password', 'x');
  await submit();
  ok((await text()).includes('That email and password don’t match'), 'wrong@ shows wrong password');
  await type('email', 'unconfirmed@example.com'); await submit();
  ok((await text()).includes('Confirm your email before you log in.'), 'unconfirmed@ shows confirm message');
  await type('email', 'offline@example.com'); await submit();
  ok((await text()).includes('We couldn’t reach the server'), 'offline@ shows no connection');

  // register
  await clickText('Create an account');
  await sleep(200);
  ok(await h1() === 'Create your account' && new URL(p.url()).pathname === '/register', 'Create account screen');
  await type('name', 'Ewa Test'); await type('email', 'ewa@example.com'); await type('password', 'abc');
  await submit();
  ok((await text()).includes('Your password needs at least 8 characters, 1 number and 1 special character.'), 'password rules message');
  await shot('register');
  await type('password', 'abcdef1!'); await submit();
  ok(await h1() === 'Check your email' && (await text()).includes('ewa@example.com'), 'Check your email with the address');
  await clickText('Send the email again'); await sleep(1200);
  ok((await text()).includes('Send again in'), 'resend waits');
  await clickText('Act as if you opened the link');
  await sleep(400);
  ok(new URL(p.url()).pathname === '/' && !!(await p.$('header')), 'link opens the app on Month');
  t = await text();
  ok(t.includes('Old item') || (await p.evaluate(() => !!localStorage.getItem('hbp-v2-budget:' + localStorage.getItem('hbp-v2-session')))), 'old budget saved under the account');
  ok(await p.evaluate(() => !localStorage.getItem('hbp-v2-budget')), 'old budget key removed');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hbp-v2-budget:' + localStorage.getItem('hbp-v2-session'))).items.some((i) => i.title === 'Old item')), 'first account got the old item');

  // reload keeps the session
  await p.reload(); await sleep(400);
  ok(!!(await p.$('header')), 'reload keeps you logged in');
  // account menu: name, email, Log out
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  t = await text();
  ok(t.includes('Ewa Test') && t.includes('ewa@example.com'), 'account menu shows name and email');
  await shot('menu');
  await clickText('Log out', '[role=menuitem]'); await sleep(400);
  ok(await h1() === 'Log in' && (await text()).includes('You’re logged out.'), 'Log out → Log in with notice');

  // a second email gets its own empty budget
  await type('email', 'other@example.com'); await type('password', 'x'); await submit();
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hbp-v2-budget:' + localStorage.getItem('hbp-v2-session')) || '{"items":[]}').items.length === 0), 'new email: empty budget');
  ok(!(await text()).includes('Old item'), 'new email does not see the old item');
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  await clickText('Log out', '[role=menuitem]'); await sleep(400);

  // the first account again: its data is back
  await type('email', 'EWA@example.com'); await type('password', 'x'); await submit();
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hbp-v2-budget:' + localStorage.getItem('hbp-v2-session'))).items.some((i) => i.title === 'Old item')), 'same email (other case) opens the same budget');
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  await clickText('Log out', '[role=menuitem]'); await sleep(400);

  // forgot → sent → reset → login notice
  await clickText('Forgot password?'); await sleep(200);
  ok(await h1() === 'Reset your password', 'Reset your password screen');
  await type('email', 'ewa@example.com'); await submit();
  ok(await h1() === 'Check your email' && (await text()).includes('If there’s an account for ewa@example.com'), 'reset link sent');
  await clickText('Act as if you opened the link'); await sleep(200);
  ok(await h1() === 'Set a new password', 'Set a new password screen');
  await type('password', 'short'); await submit();
  ok((await text()).includes('Your password needs at least'), 'new password checked');
  await type('password', 'longer1!pass'); await submit();
  ok(await h1() === 'Log in' && (await text()).includes('Password changed. You can log in now.'), 'back to Log in with notice');

  // Google
  await clickText('Continue with Google'); await sleep(300);
  ok((await text()).includes('Google’s own window opens here'), 'Google window');
  await clickText('Continue as Anna Example'); await sleep(400);
  ok(!!(await p.$('header')), 'Google logs in');

  // theme button on the login screen
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  await clickText('Log out', '[role=menuitem]'); await sleep(400);
  const before = await p.evaluate(() => document.documentElement.classList.contains('dark'));
  await p.click('main ~ button, button.absolute');
  await sleep(200);
  ok(before !== await p.evaluate(() => document.documentElement.classList.contains('dark')), 'theme button works on Log in');
  await shot('login-theme');
  // the light/dark button is one choice for this browser: login screens and app stay in step (owner, 7 Dec 2026)
  const dark = () => p.evaluate(() => document.documentElement.classList.contains('dark'));
  const onLogin = await dark();
  await type('email', 'ewa@example.com'); await type('password', 'x'); await submit();
  await closeTour();
  ok(await dark() === onLogin, 'theme from the login screen stays after login');
  const toggled = await p.evaluate(() => { const b = [...document.querySelectorAll('header button')].find((x) => /theme/i.test(x.textContent)); b.click(); return true; });
  await sleep(200);
  const inApp = await dark();
  ok(toggled && inApp !== onLogin, 'theme button inside the app');
  await p.reload(); await sleep(500);
  ok(await dark() === inApp, 'theme kept after reload');
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  await clickText('Log out', '[role=menuitem]'); await sleep(400);
  ok(await dark() === inApp, 'theme kept after Log out');
  await type('email', 'other@example.com'); await type('password', 'x'); await submit();
  ok(await dark() === inApp, 'another account opens in the same theme');
  await closeTour(); await p.click('header button.rounded-full'); await sleep(300);
  await clickText('Log out', '[role=menuitem]'); await sleep(400);
  // back/forward between login screens
  await clickText('Create an account'); await sleep(200);
  await p.goBack(); await sleep(300);
  ok(await h1() === 'Log in', 'Back returns to Log in');

  ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fails ? `${fails} FAILED` : 'all passed');
  await b.close();
})();
