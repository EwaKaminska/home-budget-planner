// Step 13 part 2: the account's language is kept in the login data (user_metadata.language), so Supabase's emails
// (sign-up, reset, email change) come in it. Checks: after login it matches the account's language; Settings ›
// Preferences › Polski / English changes it on the server; the app's name "Home Budget Planner" fits the header.
// Sends no email. node emaillang.cjs <path to app/.env.test> [width]
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, URL } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const errors = [];
  const fails = [];
  const ok = (cond, what) => (cond ? console.log('ok  ', what) : (fails.push(what), console.log('FAIL', what)));
  const p = await b.newPage();
  await p.setViewport({ width: W, height: 900 });
  p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push('CONSOLE ' + m.text()));
  // the language in the login data on the server (getUser asks the server, not this browser's copy)
  const serverLang = () => p.evaluate(async () => {
    const { supabase } = await import('/src/lib/supabase.ts');
    const { data } = await supabase.auth.getUser();
    return data.user?.user_metadata?.language ?? null;
  });
  const until = async (want) => { for (let i = 0; i < 20; i++) { if ((await serverLang()) === want) return true; await sleep(500); } return false; };
  // the app's name in the header: shown whole, not cut, inside the window
  const nameFits = () => p.evaluate(() => {
    const el = [...document.querySelectorAll('header *')].find((e) => e.children.length === 0 && e.textContent.trim() === 'Home Budget Planner');
    if (!el) return 'not shown';
    const r = el.getBoundingClientRect();
    return el.scrollWidth <= el.clientWidth + 1 && r.right <= innerWidth ? 'ok' : `cut (${Math.round(r.width)} px)`;
  });

  await logIn(p, env);
  // a wiped test account starts as a new one, in the device's language (Chrome on a Polish Mac: pl)
  const accountLang = await p.evaluate(async () => (await window.__mod('budget/store')).prefs.language);
  ok(await until(accountLang), `after login the login data has the account language (${accountLang})`);
  ok(await p.evaluate(() => document.title.includes('Home Budget Planner')), 'tab title has the new name');
  const fit = await nameFits();
  if (fit !== 'not shown') ok(fit === 'ok', `name in the header fits (${fit})`);
  else console.log('info  name not shown in the header at this width');

  await p.goto(URL + '/settings/preferences');
  await p.waitForSelector('#pref-language');
  await p.select('#pref-language', 'pl');
  ok(await until('pl'), 'Preferences › Polski: login data becomes pl');
  await p.screenshot({ path: `emaillang-pl-${W}.png` });
  await p.select('#pref-language', 'en');
  ok(await until('en'), 'Preferences › English: login data back to en');
  // leave the test account in English for the next scripts: wait until the profile has it on the server too
  const profileLang = () => p.evaluate(async () => {
    const { supabase } = await import('/src/lib/supabase.ts');
    const { data: s } = await supabase.auth.getSession();
    const { data } = await supabase.from('profiles').select('language').eq('id', s.session.user.id).single();
    return data?.language;
  });
  for (let i = 0; i < 20 && (await profileLang()) !== 'en'; i++) await sleep(500);
  ok((await profileLang()) === 'en', 'test account left in English on the server');

  if (errors.length) errors.forEach((e) => console.log(e));
  ok(!errors.length, 'no console errors');
  console.log(fails.length ? `${fails.length} FAIL` : 'ALL PASS');
  await b.close();
  process.exit(fails.length ? 1 : 0);
})();
