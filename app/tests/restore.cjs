// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
const fs = require('fs'); const puppeteer = require('puppeteer-core');
const env = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const W = +(process.argv[3] || 1440);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage(); await p.setViewport({ width: W, height: 900 });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(APP + '/login'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await wait(1000);
  await p.type('#email', env.TEST_B_EMAIL); await p.type('#password', env.TEST_B_PASSWORD); await p.click('form button[type=submit]');
  await p.waitForFunction(() => location.pathname === '/', { timeout: 10000 }); await wait(1000);
  const r = await p.evaluate(async () => { const { supabase } = await import('/src/lib/supabase.ts'); const { data } = await supabase.auth.getSession(); const x = await supabase.from('profiles').update({ deleted_at: new Date().toISOString() }).eq('id', data.session.user.id); return x.error?.message || 'ok'; });
  ok(r === 'ok', 'Ben put in the trash (as part C will do)');
  await p.reload(); await wait(2000);
  let t = await p.evaluate(() => document.body.innerText);
  ok(t.includes('Your account is deleted') && t.includes('removed for good on') && t.includes('Restore my account') && !t.includes('Year'), 'restore screen, app closed');
  await p.screenshot({ path: `restore-${W}.png` });
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.innerText.includes('Restore my account')).click());
  await p.waitForFunction(() => location.pathname === '/' && document.body.innerText.includes('Year'), { timeout: 10000 }).catch(() => {});
  t = await p.evaluate(() => document.body.innerText);
  ok(t.includes('Year') && !t.includes('Your account is deleted'), 'restored: app opens');
  const d = await p.evaluate(async () => { const { supabase } = await import('/src/lib/supabase.ts'); const x = await supabase.from('profiles').select('deleted_at').maybeSingle(); return x.data ? String(x.data.deleted_at) : 'none'; });
  ok(d === 'null', 'deleted_at cleared on the server');
  ok(errors.length === 0, 'no console errors ' + errors.join(' | ').slice(0, 200));
  await b.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
