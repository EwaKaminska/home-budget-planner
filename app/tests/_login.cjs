// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Shared login for the browser checks (step 9 part D): logs in a real Supabase test account through the Log in form.
// The passwords are read from app/.env.test (path given as the first argument of every script) and never printed.
//   const { readEnv, logIn } = require('./_login.cjs');
//   const env = readEnv(process.argv[2]);
//   const id = await logIn(p, env);                        // account A, tour and start window already answered
//   const id = await logIn(p, env, { first: true });       // account A as a new account: the tour starts by itself
//   options: who 'A' | 'B'; storage {key: value} put in localStorage before logging in (e.g. 'hbp-v2-theme-now');
//   keep: true keeps the account's budget on the server (default: emptied, see below).
// Since step 12 the budget, prefs and profile photo live on the server: every login empties the test account's budget
// there and resets its preferences and photo (then reloads), so each script starts as a new account's empty budget
// (the starter categories come back). The browser is emptied too (localStorage cleared).
const fs = require('fs');
const URL = APP;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function readEnv(file) {
  if (!file || !fs.existsSync(file)) {
    console.log('Give the path to app/.env.test as the first argument.');
    process.exit(2);
  }
  return Object.fromEntries(fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
}

// The page loads /src/<name>.ts twice (HMR ?t=): use the earliest loaded copy, the one the app uses.
const MOD = `window.__mod = (n) => { const e = performance.getEntriesByType('resource').filter(r => r.name.includes('/src/' + n + '.ts')).sort((a,b)=>a.startTime-b.startTime)[0]; return import(e ? e.name : '/src/' + n + '.ts'); };`;

async function formLogIn(p, email, password) {
  await p.waitForSelector('#email', { timeout: 10000 });
  // empty the fields first (after Log out the form keeps the email)
  for (const [sel, v] of [['#email', email], ['#password', password]]) {
    await p.$eval(sel, (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.type(sel, v);
  }
  await p.click('form button[type=submit]');
  await p.waitForFunction(() => location.pathname === '/', { timeout: 15000 });
  await wait(1500);
}
const userId = (p) => p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sb-')))).user.id);
const setServerFlags = (p, v) => p.evaluate(async (v) => {
  const { supabase } = await window.__mod('lib/supabase');
  const { data } = await supabase.auth.getSession();
  const r = await supabase.from('profiles').update({ tour_seen: v, start_done: v }).eq('id', data.session.user.id);
  return r.error?.message || 'ok';
}, v);

// Empties the logged-in test account on the server: all budget rows (the built-in "Other" stays), preferences, photo.
const wipeServer = (p) => p.evaluate(async () => {
  const { supabase } = await window.__mod('lib/supabase');
  const { data } = await supabase.auth.getSession();
  const id = data.session.user.id;
  for (const t of ['openings', 'month_plans', 'group_plans', 'items', 'recurrence_rules', 'categories', 'goals', 'places']) {
    let q = supabase.from(t).delete().eq('user_id', id);
    if (t === 'categories' || t === 'places') q = q.eq('is_other', false);
    const r = await q;
    if (r.error) return t + ': ' + r.error.message;
  }
  await supabase.from('categories').update({ plan: null }).eq('user_id', id);
  const r = await supabase.from('profiles').update({ currency: 'PLN', theme: 'system', language: 'en', ui: {}, photo: null, no_google_photo: false }).eq('id', id);
  return r.error?.message || 'ok';
});

async function logIn(p, env, { who = 'A', first = false, storage = {}, keep = false } = {}) {
  const email = env[`TEST_${who}_EMAIL`], password = env[`TEST_${who}_PASSWORD`];
  await p.goto(URL + '/login');
  await p.evaluate((storage) => {
    localStorage.clear(); sessionStorage.clear();
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, storage);
  await p.reload();
  await formLogIn(p, email, password);
  await p.evaluate(MOD);
  const id = await userId(p);
  if (!keep) {
    const w = await wipeServer(p);
    if (w !== 'ok') throw new Error('could not empty the test account: ' + w);
    if (!first) { await p.reload(); await wait(2000); await p.evaluate(MOD); }
  }
  if (first) {
    // make it a new account again: flags off on the server and in this browser, log out, log in through the form
    if ((await setServerFlags(p, false)) !== 'ok') throw new Error('could not reset the tour flags');
    await p.evaluate(async (id) => {
      localStorage.removeItem('hbp-v2-flags:' + id);
      const a = await window.__mod('budget/account');
      await a.logOut();
    }, id);
    await p.waitForFunction(() => location.pathname === '/login', { timeout: 10000 });
    await p.evaluate((id) => { for (const k of Object.keys(localStorage)) if (k.endsWith(':' + id)) localStorage.removeItem(k); }, id);
    await formLogIn(p, email, password);
    await p.evaluate(MOD);
    return id;
  }
  // an older run may have left the flags off: close the tour and the start window (both turn the flags on)
  for (let i = 0; i < 2; i++) {
    const open = await p.evaluate(() => !!document.querySelector('dialog[open], [data-start-window]'));
    if (!open) break;
    await p.keyboard.press('Escape'); await wait(700);
  }
  return id;
}

/** Logged in through the form (e.g. test account B): the scripts read English texts, so set the account to English
 * (profiles.language defaults to 'pl') and reload when it was another language. */
async function english(p) {
  const changed = await p.evaluate(async () => {
    const { supabase } = await import('/src/lib/supabase.ts');
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return false;
    const { data } = await supabase.from('profiles').select('language').eq('id', s.session.user.id).single();
    localStorage.setItem('hbp-v2-lang', 'en');
    if (data?.language === 'en') return false;
    await supabase.from('profiles').update({ language: 'en' }).eq('id', s.session.user.id);
    return true;
  });
  if (changed) { await p.reload(); await wait(1500); }
}

module.exports = { readEnv, logIn, MOD, URL, wait, english };
