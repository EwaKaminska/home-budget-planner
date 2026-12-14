// Step 14: the privacy policy page and its links (Log in, Create account, Settings › Data).
// Run: node privacy.cjs <path to app/.env.test> [width]   (dev server running; passwords are read, never printed)
// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://budget.digitalstory.pl
// (on the live app the Settings part is skipped: logging in reads the app's code, which only the dev server serves)
const puppeteer = require('puppeteer-core');
const { readEnv, logIn, URL, wait } = require('./_login.cjs');
const env = readEnv(process.argv[2]);
const W = +(process.argv[3] || 1440);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  const link = () => p.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => x.getAttribute('href')?.startsWith('/privacy.html')); return a && { href: a.getAttribute('href'), target: a.target, text: a.innerText.trim() }; });
  // the page itself, both languages
  for (const [lang, h] of [['pl', 'Polityka prywatności'], ['en', 'Privacy policy']]) {
    await p.goto(`${URL}/privacy.html?lang=${lang}`); await wait(300);
    const s = await p.evaluate(() => ({ h1: document.querySelector('article.on h1')?.innerText, n: document.querySelectorAll('article.on').length, html: document.documentElement.lang, wide: document.documentElement.scrollWidth > innerWidth }));
    ok(s.h1 === h && s.n === 1 && s.html === lang && !s.wide, `/privacy.html?lang=${lang}: "${h}", one language, fits`);
  }
  await p.click('#switch'); await wait(100);
  ok(await p.evaluate(() => document.querySelector('article.on h1').innerText === 'Polityka prywatności'), 'EN / PL switch');
  // Log in and Create account
  await p.goto(URL + '/login'); await p.evaluate(() => localStorage.setItem('hbp-v2-lang', 'en')); await p.reload(); await wait(800);
  let l = await link();
  ok(l && l.href === '/privacy.html?lang=en' && l.target === '_blank' && l.text === 'Privacy policy', 'Log in: link "Privacy policy", new tab, English');
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Create an account')).click()); await wait(300);
  l = await link();
  ok(l && l.href === '/privacy.html?lang=en', 'Create account: link');
  // Settings › Data (dev server only)
  if (URL.startsWith('http://localhost')) {
  await logIn(p, env, { who: 'A' });
  await p.evaluate(() => { history.pushState(null, '', '/settings/data'); dispatchEvent(new PopStateEvent('popstate')); }); await wait(600);
  l = await link();
  ok(l && l.href === '/privacy.html?lang=en' && l.target === '_blank' && l.text === 'Privacy policy', 'Settings › Data: "Privacy policy" button, new tab');
  ok(await p.evaluate(() => [...document.querySelectorAll('h2')].some((h) => h.innerText === 'Privacy')), 'Settings › Data: "Privacy" card');
  await p.screenshot({ path: `privacy-settings-${W}.png` });
  } else console.log('SKIP Settings › Data (live app)');
  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.join(' / ') : ''));
  await b.close();
  console.log(fails ? `${fails} FAIL` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
