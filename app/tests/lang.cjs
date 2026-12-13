// Step 12 part 3: Polish and English. Login screens follow the device (or the PL / EN switch, kept in this browser);
// a new account starts in the language shown when it opened; Settings › Preferences changes it on every device;
// the built-in "Other" shows as "Inne" but stays "Other" on the server; the demo and starter categories follow the
// language; Polish counted words. node lang.cjs <path to app/.env.test> [width]
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, MOD, URL } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const errors = [];
  const fails = [];
  const ok = (cond, what) => (cond ? console.log('ok  ', what) : (fails.push(what), console.log('FAIL', what)));
  const page = async (ctx, lang) => {
    const p = await ctx.newPage();
    await p.setViewport({ width: W, height: 900 });
    if (lang) await p.evaluateOnNewDocument((l) => { Object.defineProperty(navigator, 'language', { get: () => l }); Object.defineProperty(navigator, 'languages', { get: () => [l] }); }, lang);
    p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    p.on('console', (m) => (m.type() === 'error' || m.text().includes('Missing text')) && errors.push('CONSOLE ' + m.text()));
    return p;
  };
  const text = (p) => p.evaluate(() => document.body.innerText);
  const S = (p, fn, arg) => p.evaluate(async (fn, arg) => {
    const s = await window.__mod('budget/store');
    return new Function('s', 'arg', 'return (' + fn + ')(s, arg)')(s, arg);
  }, fn.toString(), arg);

  // ---- login screens: the device's language
  const en = await page(b, 'en-US');
  await en.goto(URL + '/login'); await en.evaluate(() => localStorage.clear()); await en.reload(); await sleep(1200);
  ok((await text(en)).includes('Log in') && (await en.evaluate(() => document.documentElement.lang)) === 'en', 'an English device: login screens in English');
  await en.close();
  const p = await page(b, 'pl-PL');
  await p.goto(URL + '/login'); await p.evaluate(() => localStorage.clear()); await p.reload(); await sleep(1200);
  ok((await text(p)).includes('Zaloguj się') && (await p.evaluate(() => document.documentElement.lang)) === 'pl', 'a Polish device: login screens in Polish');
  ok((await p.$eval('[data-language-switch] [aria-hidden]', (e) => e.textContent.trim())) === 'EN', 'the switch offers EN');
  await p.click('[data-language-switch]'); await sleep(400);
  ok((await text(p)).includes('Log in'), 'EN: the screens switch to English');
  await p.reload(); await sleep(1200);
  ok((await text(p)).includes('Log in'), 'the choice stays in this browser');
  await p.click('[data-language-switch]'); await sleep(400);
  ok((await text(p)).includes('Zaloguj się'), 'PL again');

  // ---- a new account (emptied) opens in Polish: starter categories, "Inne", Polish texts
  await logIn(p, env, { storage: { 'hbp-v2-lang': 'pl' } });
  // the login applied the test account's old language: make it new again, opened from the Polish screens
  await p.evaluate(async () => {
    const { supabase } = await window.__mod('lib/supabase');
    const { data: s } = await supabase.auth.getSession();
    const id = s.session.user.id;
    await supabase.from('categories').delete().eq('user_id', id).eq('is_other', false);
    await supabase.from('profiles').update({ ui: {}, language: 'pl' }).eq('id', id);
    localStorage.setItem('hbp-v2-lang', 'pl');
    for (const k of Object.keys(localStorage)) if (k.startsWith('hbp-v2-cache:')) localStorage.removeItem(k);
  });
  await p.reload(); await sleep(2500); await p.evaluate(MOD);
  const prof = async () => p.evaluate(async () => {
    const { supabase } = await window.__mod('lib/supabase');
    const { data: s } = await supabase.auth.getSession();
    const { data } = await supabase.from('profiles').select('language').eq('id', s.session.user.id).single();
    const { data: others } = await supabase.from('categories').select('name').eq('is_other', true);
    return { language: data.language, others: others.map((o) => o.name) };
  });
  await S(p, async (s) => { await new Promise((r) => setTimeout(r, 600)); await s.flushSaves(); });
  ok((await prof()).language === 'pl', 'a new account is saved as Polish (the language it opened in)');
  ok((await S(p, (s) => s.budget.value.categories.filter((c) => !c.other).map((c) => c.name).sort().join())) === 'Czynsz,Fundusz awaryjny,Jedzenie na mieście,Kredyt,Spożywcze,Wynagrodzenie', 'starter categories in Polish');
  ok((await S(p, (s) => s.budget.value.categories.filter((c) => c.other).every((c) => c.name === 'Inne'))), 'the built-in Other shows as “Inne”');
  ok((await prof()).others.every((n) => n === 'Other'), '…and stays “Other” on the server');
  ok((await text(p)).includes('Jeszcze nic tu nie ma'), 'the Month page in Polish');

  // the demo in Polish
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Zobacz przykładowy budżet')).click()); await sleep(1200);
  const t1 = await text(p);
  ok(t1.includes('Oglądasz przykładowe dane') && t1.includes('Spożywcze') && t1.includes('Czynsz') && !/\bGroceries\b/.test(t1), 'the demo in Polish');
  await S(p, (s) => s.closeDemo()); await sleep(300);

  // a Polish counted word
  ok(await p.evaluate(async () => { const { t } = await window.__mod('i18n/index'); return [1, 2, 5, 22, 25].map((n) => t('toast.copied', { n, month: 'X' })).join('|') === 'Skopiowano 1 pozycję z: X|Skopiowano 2 pozycje z: X|Skopiowano 5 pozycji z: X|Skopiowano 22 pozycje z: X|Skopiowano 25 pozycji z: X'; }), 'Polish counted words (1 pozycję, 2 pozycje, 5 pozycji)');

  // ---- Settings › Preferences: English on every device
  await p.evaluate(() => { history.pushState(null, '', '/settings/preferences'); dispatchEvent(new PopStateEvent('popstate')); }); await sleep(800);
  await p.select('#pref-language', 'en'); await sleep(1200);
  ok((await text(p)).includes('Preferences') && (await p.evaluate(() => document.documentElement.lang)) === 'en', 'Preferences › English: the app switches at once');
  ok((await S(p, (s) => s.budget.value.categories.filter((c) => c.other).every((c) => c.name === 'Other'))), '“Other” in English');
  await S(p, async (s) => s.flushSaves());
  ok((await prof()).language === 'en', 'the language saved on the server');
  const cats = () => p.evaluate(async () => {
    const { supabase } = await window.__mod('lib/supabase');
    const { data } = await supabase.from('categories').select('name').eq('is_other', false);
    return data.map((c) => c.name).sort().join();
  });
  ok((await cats()) === 'Eating out,Emergency fund,Groceries,Loan,Rent,Salary', 'untouched starter categories follow the language (saved on the server)');
  // a renamed starter is the person's own text: it stays
  await S(p, (s) => { s.budget.value.categories.find((c) => c.name === 'Rent').name = 'Mieszkanie'; });
  await S(p, async (s) => { await new Promise((r) => setTimeout(r, 400)); await s.flushSaves(); });
  await p.select('#pref-language', 'pl'); await sleep(1200); await S(p, async (s) => { await new Promise((r) => setTimeout(r, 400)); await s.flushSaves(); });
  ok((await cats()) === 'Fundusz awaryjny,Jedzenie na mieście,Kredyt,Mieszkanie,Spożywcze,Wynagrodzenie', 'back to Polish; a renamed one (“Mieszkanie”) stays');
  await p.select('#pref-language', 'en'); await sleep(1200); await S(p, async (s) => s.flushSaves());
  const other = await page(await b.createBrowserContext(), 'pl-PL');
  await logIn(other, env, { keep: true, storage: { 'hbp-v2-lang': 'pl' } });
  ok((await text(other)).includes('Month') && !(await text(other)).includes('Miesiąc'), 'another device (set to Polish) opens the account in English');
  await other.close();
  // log out: the login screens keep the account's language
  await p.evaluate(async () => (await window.__mod('budget/account')).logOut()); await sleep(1500);
  ok((await text(p)).includes('Log in'), 'after Log out the login screens keep the account’s language');

  await b.close();
  if (errors.length) fails.push('console: ' + errors.slice(0, 5).join(' / '));
  console.log(fails.length ? '\nFAIL\n' + fails.join('\n') : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
