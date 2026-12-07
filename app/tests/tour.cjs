// Tour check (step 6b part 2). Dev server running. Run from a temporary folder with puppeteer-core:
//   node tour.cjs [width] [height]   (default 1440 900; also 1024 768, 768 1024, 390 844 for phones with gestures)
// Every step: the card is fully inside the window, the part it talks about is found and inside the spotlight,
// the page under it doesn't scroll by wheel. End: Skip puts back own data; "Explore demo" stays in the demo;
// the tour starts by itself only once per account; the start window (part 3) waits for own data and comes once. 12 cards (Year and avatar steps dropped, owner 7 Dec 2026). Screenshots tour-<step>-<width>.png in this folder.
const puppeteer = require('puppeteer-core');
const W = +(process.argv[2] || 1440), H = +(process.argv[3] || 900);
const PHONE = W < 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const p = await b.newPage();
  await p.setViewport({ width: W, height: H, hasTouch: PHONE, isMobile: PHONE });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const cdp = await p.target().createCDPSession();
  const swipe = async (dx, dy) => {
    const box = await p.$eval('dialog[open] section', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 40 }; });
    const pt = (x, y) => [{ x, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(box.x, box.y) });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(box.x + dx * i / 6, box.y + dy * i / 6) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(600);
  };
  const state = () => p.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    if (!d) return null;
    const c = d.querySelector('section').getBoundingClientRect();
    const s = d.querySelector('.tour-spot').getBoundingClientRect();
    return {
      title: d.querySelector('h2').textContent.trim(), count: d.querySelector('section p')?.textContent.trim(),
      card: { l: c.left, t: c.top, r: c.right, b: c.bottom }, spot: { l: s.left, t: s.top, r: s.right, b: s.bottom, w: s.width, h: s.height },
      vw: innerWidth, vh: innerHeight, scrollY, docW: document.documentElement.scrollWidth,
    };
  });
  // part the step points at (same selectors as tour.ts)
  const targets = {
    'One budget for each month': '[data-tour=month-nav]', 'Your balance': '[data-tour=tile-balance]', 'Each group at a glance': '[data-tour=tile-expenses]',
    'Items or categories': '[data-tour=section-expenses] [data-tour=view-switch]', 'A plan for each category': '[data-tour=section-expenses] [data-tour=plan]',
    'Add a transaction': '[data-tour=add]', 'Repeating items': '[data-tour=section-bills] [data-tour=row][data-repeat=yes]', 'Tick it when it’s paid': '[data-tour=section-bills] [data-tour=row][data-open=yes] [data-tour=status]',
    'What’s left to pay': '[data-tour=still-to-pay]', 'Two charts': '[data-tour=chart]',
  };
  const targetRect = (sel) => p.evaluate((sel) => {
    const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  }, sel);

  // a new account logs in through the form: the tour starts by itself
  await p.goto('http://localhost:5173/login');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('hbp-v2-prefs', JSON.stringify({ theme: 'light', currency: 'PLN', sectionView: {} })); });
  await p.reload(); await sleep(300);
  await p.type('#email', 'tour@example.com'); await p.type('#password', 'x');
  await p.click('form button[type=submit]'); await sleep(1500);
  let s = await state();
  ok(s && s.title === 'Welcome to Budget planner', 'tour starts by itself after the first login');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hbp-v2-accounts'))[localStorage.getItem('hbp-v2-session')].tourSeen === true), 'account marked tourSeen');

  const inWindow = (c, s) => c.l >= 15.5 - (PHONE ? 16 : 0) && c.t >= (PHONE ? 0 : 15.5) && c.r <= s.vw - (PHONE ? 0 : 15.5) + 0.5 && c.b <= s.vh + 0.5;
  let n = 0;
  for (;;) {
    s = await state();
    if (!s) break;
    n++;
    ok(inWindow(s.card, s), `${n} "${s.title}": card inside the window (${Math.round(s.card.l)},${Math.round(s.card.t)}–${Math.round(s.card.r)},${Math.round(s.card.b)} in ${s.vw}×${s.vh})`);
    const sel = targets[s.title];
    if (sel) {
      const r = await targetRect(sel);
      ok(!!r, `   part found (${sel})`);
      if (r) {
        const covered = s.spot.w > 0 && s.spot.l <= r.l + 1 && s.spot.r >= r.r - 1 && s.spot.t <= Math.max(r.t, 0) + 1;
        ok(covered, '   part inside the spotlight');
        const overlap = !(s.card.r <= r.l || s.card.l >= r.r || s.card.b <= r.t || s.card.t >= r.b);
        ok(!overlap || (r.b - r.t) > s.vh * 0.5, '   card doesn’t cover the part');
      }
    }
    ok(s.docW <= s.vw, '   nothing sticks out sideways');
    await p.screenshot({ path: `tour-${String(n).padStart(2, '0')}-${W}.png` });
    if (n === 3) {
      const y = s.scrollY;
      await p.mouse.move(s.vw / 2, 10); await p.mouse.wheel({ deltaY: 600 }); await sleep(300);
      ok((await state()).scrollY === y, '   wheel doesn’t scroll the page under the tour');
    }
    if (s.title === 'You’re ready') break;
    if (PHONE && n === 2) {
      await swipe(-150, 0); ok((await state()).title === 'Your balance', '   swipe left = next');
      await swipe(150, 0); ok((await state()).title === 'One budget for each month', '   swipe right = back');
      await swipe(0, 120); ok((await state())?.title === 'One budget for each month', '   a short swipe down doesn’t close');
      await swipe(-150, 0); continue;
    }
    const btns = await p.$$('dialog[open] section button');
    await btns[btns.length - 1].click();
    await sleep(500);
  }
  ok(n === 12, `12 cards (${n})`);

  // "Explore demo" stays in the demo
  await p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Explore demo').click());
  await sleep(500);
  ok(!(await state()) && (await p.evaluate(() => document.body.innerText)).includes('You’re viewing demo data'), 'Explore demo: tour closed, demo stays');
  ok(await p.evaluate(() => !JSON.parse(localStorage.getItem('hbp-v2-prefs:' + localStorage.getItem('hbp-v2-session')) || '{}').sectionView?.expenses), 'section view put back');

  // reload: no tour again (once per account)
  await p.reload(); await sleep(800);
  ok(!(await state()), 'reload: the tour doesn’t start again');
  // back on own data the start window (part 3) shows; Esc = Skip, never asked again
  ok(!!(await p.$('[data-start-window]')), 'reload after Explore demo: own data, the start window shows');
  await p.keyboard.press('Escape'); await sleep(400);
  ok(!(await p.$('[data-start-window]')), 'Esc skips the start window');

  // Take the tour again from the account menu; Esc / swipe down skips and puts back own data
  await p.click('[data-tour=avatar]'); await sleep(300);
  await p.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].find((b) => b.textContent.includes('Take the tour again')).click());
  await sleep(900);
  ok((await state())?.title === 'Welcome to Budget planner', 'Take the tour again opens it');
  if (PHONE) { await swipe(0, 420); } else { await p.keyboard.press('Escape'); await sleep(400); }
  ok(!(await state()), PHONE ? 'long swipe down closes' : 'Esc closes');
  ok(!(await p.evaluate(() => document.body.innerText)).includes('You’re viewing demo data'), 'skip puts back own data');
  await sleep(300);
  ok(!(await p.$('[data-start-window]')), 'Take the tour again doesn’t ask the start again');

  ok(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(fails ? `${fails} FAILED` : 'all passed');
  await b.close();
})();
