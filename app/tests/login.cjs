// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Part B quick check: login screens on Supabase with test account A (password read from app/.env.test, never printed).
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const env = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const W = +(process.argv[3] || 1440);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  const errors = []; p.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && errors.push(m.text())); // 400: the deliberate wrong password p.on('pageerror', (e) => errors.push(String(e))); p.on('response', (r) => r.status() >= 400 && console.log('HTTP', r.status(), r.url().replace(/\?.*/, '') + (r.url().includes('grant_type=password') ? ' (password login)' : '')));
  const text = () => p.evaluate(() => document.body.innerText);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await p.goto(APP + '/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hbp-v2-accounts', JSON.stringify({ old1: {} })); localStorage.setItem('hbp-v2-budget:old1', '{}'); });
  await p.goto(APP + '/year'); await wait(1500);
  ok(p.url().endsWith('/login'), 'logged out: app address opens /login');
  let t = await text();
  ok(t.includes('Continue with Google') && t.includes('or use your email') && !t.includes('Prototype'), 'Google button and its "or" line (step 10), no prototype note');
  ok(await p.evaluate(() => !localStorage.getItem('hbp-v2-accounts') && !localStorage.getItem('hbp-v2-budget:old1')), 'old local accounts dropped');
  await p.type('#email', env.TEST_A_EMAIL); await p.type('#password', 'Wrong-pass1!');
  await p.click('form button[type=submit]'); await p.waitForSelector('[role=alert]', { timeout: 10000 });
  t = await text(); ok(t.includes('don’t match'), 'wrong password: message');
  await p.evaluate(() => { document.querySelector('#password').value = ''; });
  await p.click('#password', { clickCount: 3 }); await p.keyboard.press('Backspace');
  await p.type('#password', env.TEST_A_PASSWORD); await p.click('form button[type=submit]');
  await p.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 10000 }).catch(() => {});
  await wait(1500);
  ok(p.url() === APP + '/', 'logged in: app at /');
  ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('sb-'))), 'Supabase session saved');
  const id = await p.evaluate(() => { const k = Object.keys(localStorage).find((k) => k.startsWith('sb-')); return JSON.parse(localStorage.getItem(k)).user.id; });
  // close the tour if it opened
  await p.keyboard.press('Escape'); await wait(500); await p.keyboard.press('Escape'); await wait(300);
  await p.reload(); await wait(2000);
  ok(p.url() === APP + '/', 'reload: still logged in');
  ok(await p.evaluate(() => !Object.keys(localStorage).some((k) => /^hbp-v2-(budget|prefs|profile):/.test(k))), 'no budget kept in this browser (on the server since step 12)');
  await p.screenshot({ path: `in-${W}.png` });
  // log out through the account menu
  await p.click('[aria-label="Account menu"], button:has(.sr-only)').catch(() => {});
  const opened = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Account menu') || x.querySelector('.sr-only')?.textContent === 'Account menu'); b?.click(); return !!b; });
  await wait(400);
  await p.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].find((x) => x.innerText.includes('Log out'))?.click());
  await wait(1500);
  t = await text();
  ok(opened && p.url().endsWith('/login') && t.includes('You’re logged out'), 'log out: Log in with notice');
  ok(await p.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('sb-'))), 'session removed');
  await p.goto(APP + '/reset'); await wait(1500);
  ok(p.url().endsWith('/login'), '/reset without a link opens Log in');
  await p.goto(APP + '/#error=access_denied&error_code=otp_expired&error_description=x'); await wait(1500);
  t = await text(); ok(t.includes('expired or was already used') && !p.url().includes('error'), 'expired link: message, address cleaned');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Create an account')).click()); await wait(300);
  await p.type('#password', 'abc'); t = await text();
  ok(['8 characters', '1 lowercase letter', '1 uppercase letter', '1 number', '1 symbol (e.g. ! ? #)'].every((r) => t.includes(r)), '5 password hints');
  await p.screenshot({ path: `register-${W}.png` });
  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ').slice(0, 300) : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
