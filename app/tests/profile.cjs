// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Step 9 part C: Settings › Profile on the server and the tour flags in `profiles`.
const { english } = require('./_login.cjs');
// Run: node profile.cjs <path to app/.env.test> [width]   (dev server running; passwords are read, never printed)
// Account A: flags, name, email errors (no email is sent), the first email-change link, password change (and back).
// Account B: Delete account → Log in with the notice → restore screen → restore, the budget still in this browser.
const fs = require('fs'); const puppeteer = require('puppeteer-core');
const env = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const W = +(process.argv[3] || 1440);
const URL = APP;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function logIn(p, email, password) {
  await p.goto(URL + '/login'); await wait(800);
  await p.type('#email', email); await p.type('#password', password); await p.click('form button[type=submit]');
  await p.waitForFunction(() => location.pathname === '/', { timeout: 10000 }).catch(() => {}); await wait(1500);
  await english(p);
}
const server = (p, cols) => p.evaluate(async (cols) => {
  const { supabase } = await import('/src/lib/supabase.ts');
  const x = await supabase.from('profiles').select(cols).maybeSingle(); return x.data;
}, cols);
const text = (p) => p.evaluate(() => document.body.innerText);
const clickButton = (p, label) => p.evaluate((l) => [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === l)?.click(), label);
async function setField(p, sel, value) {
  // empty it the way typing does (works for every field type), then type
  await p.$eval(sel, (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.focus(sel);
  if (value) await p.type(sel, value);
}
const fieldError = (p, id) => p.evaluate((id) => document.getElementById(id)?.textContent?.trim() ?? '', id);

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && errors.push(m.text()));
  await p.goto(URL + '/login'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });

  // ---- A: tour flags in profiles ----
  await logIn(p, env.TEST_A_EMAIL, env.TEST_A_PASSWORD);
  const id = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sb-')))).user.id);
  const before = await server(p, 'name, tour_seen, start_done');
  const tourOpen = () => p.evaluate(() => !!document.querySelector('dialog[open], [role=dialog]'));
  if (!before.tour_seen) {
    ok(await tourOpen(), 'A without tour_seen on the server: the tour opens');
    await p.keyboard.press('Escape'); await wait(800);
  }
  if (!before.start_done) {
    const t = await text(p); ok(t.includes('Let’s start your budget') || t.includes("Let's start your budget"), 'start window after the tour');
    await p.keyboard.press('Escape'); await wait(800);
  }
  let s = await server(p, 'tour_seen, start_done');
  ok(s.tour_seen === true && s.start_done === true, 'tour_seen and start_done saved in profiles');
  // a new browser (no local copy of the flags): no tour, no start window
  await p.evaluate((id) => localStorage.removeItem('hbp-v2-flags:' + id), id);
  await p.goto(URL + '/'); await wait(2000);
  const open = await p.evaluate(() => [...document.querySelectorAll('dialog[open], [role=dialog]')].map((e) => e.textContent.slice(0, 60)).join(' | '));
  ok(!open, 'flags from the server: no tour or start window in a "new browser"' + (open ? ': ' + open : ''));
  // a flag saved only in this browser (before part C) goes to the server
  // (checked by reading the merge: local true + server true stays true; the server never goes back to false)
  ok((await server(p, 'tour_seen')).tour_seen === true, 'server flag stays on');

  // ---- A: name ----
  const original = before.name;
  await p.goto(URL + '/settings/profile'); await wait(1200);
  let t = await text(p);
  ok(!t.includes('Prototype'), 'no prototype note');
  ok(t.includes(env.TEST_A_EMAIL) && !(await p.$('#new-email')) && !(await p.$('#pw-current')), 'email shown as text, change forms closed');
  const saveShown = () => p.evaluate(() => [...document.querySelectorAll('button')].some((x) => x.innerText.trim() === 'Save changes'));
  ok(!(await saveShown()), 'no Save changes before editing');
  await p.focus('#profile-name'); await wait(200);
  ok(await saveShown(), 'cursor in Name: Save changes and Cancel show');
  await clickButton(p, 'Cancel'); await wait(200);
  ok(!(await saveShown()), 'Cancel hides them');
  ok(await p.evaluate(() => !!document.querySelector('button[title="Change photo"]')), 'the avatar is the photo button');
  await setField(p, '#profile-name', ''); await p.click('form button[type=submit]'); await wait(300);
  ok((await fieldError(p, 'profile-name-error')).length > 0, 'empty name refused');
  await setField(p, '#profile-name', 'Anna Part C'); await p.click('form button[type=submit]'); await wait(1500);
  ok((await server(p, 'name')).name === 'Anna Part C', 'name saved on the server');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.querySelector('.sr-only')?.textContent === 'Account menu')?.click()); await wait(400);
  ok((await text(p)).includes('Anna Part C'), 'account menu shows the new name');
  await p.keyboard.press('Escape'); await wait(300);
  await p.reload(); await wait(2000);
  ok((await p.$eval('#profile-name', (e) => e.value)) === 'Anna Part C', 'name after reload (from the server)');
  // put the name back as it was (an empty name can't be saved from the app, so straight through the client)
  await p.evaluate(async (id, name) => { const { supabase } = await import('/src/lib/supabase.ts'); await supabase.from('profiles').update({ name }).eq('id', id); }, id, original);
  ok((await server(p, 'name')).name === original, 'name put back');

  // ---- A: email (no email is sent in these checks) ----
  const emailSubmit = () => p.evaluate(() => document.querySelector('#new-email').form.querySelector('button[type=submit]').click());
  await clickButton(p, 'Change email'); await wait(300);
  ok(await p.evaluate(() => document.activeElement?.id === 'new-email'), 'Change email opens the form, cursor in New email');
  await p.keyboard.press('Escape'); await wait(300);
  ok(!(await p.$('#new-email')) && (await p.evaluate(() => document.activeElement?.innerText.trim())) === 'Change email', 'Esc closes it, focus back on the button');
  await clickButton(p, 'Change email'); await wait(300);
  await p.type('#new-email', 'not-an-email'); await emailSubmit(); await wait(300);
  ok((await fieldError(p, 'new-email-error')).includes('Check the email'), 'wrong email refused');
  await setField(p, '#new-email', env.TEST_A_EMAIL); await emailSubmit(); await wait(300);
  ok((await fieldError(p, 'new-email-error')).includes('already your email'), 'same email refused');
  await setField(p, '#new-email', env.TEST_B_EMAIL); await emailSubmit(); await wait(2500);
  ok((await fieldError(p, 'new-email-error')).includes('already has an account'), 'email of another account: message');
  ok(!(await text(p)).includes('Waiting for confirmation'), 'no waiting note');
  await p.screenshot({ path: `profile-email-${W}.png`, fullPage: true });
  await clickButton(p, 'Cancel'); await wait(300);
  // the first of the two email-change links
  // (a link from an email opens a new tab, so a new page here: a hash change in the same page doesn't reload it)
  const pl = await b.newPage(); await pl.setViewport({ width: W, height: 900 });
  await pl.goto(URL + '/#message=Confirmation+link+accepted.+Please+proceed+to+confirm+link+sent+to+the+other+email'); await wait(2500);
  t = await text(pl);
  ok(t.includes('One address confirmed') && !pl.url().includes('message'), 'first email-change link: toast, address cleaned');
  await pl.close();

  // ---- A: password ----
  await p.goto(URL + '/settings/profile'); await wait(1200);
  const pwSubmit = () => p.evaluate(() => document.querySelector('#pw-current').form.querySelector('button[type=submit]').click());
  await clickButton(p, 'Change password'); await wait(300);
  ok(await p.evaluate(() => document.activeElement?.id === 'pw-current'), 'Change password opens the form, cursor in Current password');
  await p.type('#pw-current', 'Wrong-pass1!'); await p.type('#pw-new', 'abc'); await pwSubmit(); await wait(300);
  ok((await fieldError(p, 'pw-new-error')).length > 0, 'weak new password: message under the field');
  t = await text(p); ok(['8 characters', '1 lowercase letter', '1 uppercase letter', '1 number', '1 symbol (e.g. ! ? #)'].every((r) => t.includes(r)), '5 password hints');
  const temp = env.TEST_A_PASSWORD + 'Zz9!';
  await setField(p, '#pw-new', temp); await setField(p, '#pw-repeat', temp + 'x'); await pwSubmit(); await wait(300);
  ok((await fieldError(p, 'pw-repeat-error')).includes('don’t match'), 'repeat differs: message');
  await setField(p, '#pw-repeat', temp); await pwSubmit(); await wait(3000);
  ok((await fieldError(p, 'pw-current-error')).includes('isn’t your current password'), 'wrong current password: message');
  // a second device of A, to see it logged out
  const ctx2 = await b.createBrowserContext(); const p2 = await ctx2.newPage();
  await logIn(p2, env.TEST_A_EMAIL, env.TEST_A_PASSWORD);
  ok(p2.url() === URL + '/', 'second device logged in');
  await p.screenshot({ path: `profile-password-${W}.png`, fullPage: true });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await setField(p, '#pw-current', env.TEST_A_PASSWORD); await pwSubmit();
  await p.waitForFunction(() => document.body.innerText.includes('Password changed'), { timeout: 10000 }).catch(() => {});
  ok((await text(p)).includes('Password changed'), 'password changed: toast');
  ok(!(await p.$('#pw-current')), 'form closed');
  const refresh2 = await p2.evaluate(async () => { const { supabase } = await import('/src/lib/supabase.ts'); const r = await supabase.auth.refreshSession(); return r.error ? 'refused' : 'ok'; });
  ok(refresh2 === 'refused', 'other device logged out (its session can’t be renewed)');
  await ctx2.close();
  // back to the password in .env.test
  let back = false;
  for (let i = 0; i < 2 && !back; i++) {
    await p.goto(URL + '/settings/profile'); await wait(1200);
    await clickButton(p, 'Change password'); await wait(300);
    await p.type('#pw-current', temp); await p.type('#pw-new', env.TEST_A_PASSWORD); await p.type('#pw-repeat', env.TEST_A_PASSWORD); await pwSubmit();
    back = await p.waitForFunction(() => document.body.innerText.includes('Password changed'), { timeout: 10000 }).then(() => true, () => false);
  }
  ok(back, 'password put back to the one in .env.test');
  if (!back) console.log('!!! Test account A still has the temporary password: .env.test password + "Zz9!"');

  // ---- B: delete account, restore ----
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await logIn(p, env.TEST_B_EMAIL, env.TEST_B_PASSWORD);
  await p.keyboard.press('Escape'); await wait(500); await p.keyboard.press('Escape'); await wait(500);
  const bid = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sb-')))).user.id);
  await p.goto(URL + '/settings/profile'); await wait(1200);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'Delete account').click()); await wait(500);
  t = await text(p); ok(t.includes('logged out on all your devices') && t.includes('30 days'), 'delete window explains the 30-day trash');
  await p.evaluate(() => [...document.querySelectorAll('[role=alertdialog] button')].find((x) => x.innerText.trim() === 'Delete account').click());
  await p.waitForFunction(() => location.pathname === '/login', { timeout: 10000 }).catch(() => {}); await wait(800);
  t = await text(p); ok(p.url().endsWith('/login') && t.includes('Log in within 30 days'), 'Log in with the notice');
  ok(await p.evaluate((id) => !localStorage.getItem('hbp-v2-budget:' + id), bid), 'B’s budget not kept in this browser (it stays on the server)');
  await logIn(p, env.TEST_B_EMAIL, env.TEST_B_PASSWORD); await wait(500);
  t = await text(p); ok(t.includes('Your account is deleted') && t.includes('Restore my account'), 'log in again: restore screen');
  await clickButton(p, 'Restore my account');
  await p.waitForFunction(() => location.pathname === '/' && document.body.innerText.includes('Year'), { timeout: 10000 }).catch(() => {});
  ok((await text(p)).includes('Year'), 'restored: app opens');
  ok((await server(p, 'deleted_at')).deleted_at === null, 'deleted_at cleared');

  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ').slice(0, 300) : ''));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
