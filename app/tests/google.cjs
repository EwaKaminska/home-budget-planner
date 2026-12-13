// APP_URL: the address to check (default the dev server), e.g. APP_URL=https://home-budget-planner-clarity.vercel.app
const APP = (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");
// Step 10: the Google button and "or use your email" on Log in and Register; a click goes to Google's window
// (accounts.google.com, the app's client); a return with an error shows the message on Log in. No Google login.
const puppeteer = require('puppeteer-core')
// arguments like the other scripts: <path to app/.env.test> (not used: no login here) [width] [folder for screenshots]
const width = Number(process.argv[3] || 1440)
const out = process.argv[4] || '.'
;(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
  const p = await b.newPage()
  await p.setViewport({ width, height: 900 })
  const errors = []
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  let ok = true
  const check = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) ok = false }
  for (const view of ['login', 'register']) {
    await p.goto(`${APP}/${view}`, { waitUntil: 'networkidle0' })
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some((x) => x.textContent.includes('Continue with Google')), { timeout: 8000 }).catch(() => {})
    const s = await p.evaluate(() => {
      const g = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Continue with Google'))
      const or = [...document.querySelectorAll('p')].find((x) => x.textContent.trim() === 'or use your email')
      const form = document.querySelector('form')
      return { g: !!g, or: !!or, order: !!(g && or && form && g.compareDocumentPosition(form) & 4), h: g?.getBoundingClientRect().height }
    })
    check(`${view}: Google button, "or" line, above the form, 44 px`, s.g && s.or && s.order && Math.round(s.h) === 44)
    for (const theme of ['light', 'dark']) {
      await p.evaluate((th) => document.documentElement.classList.toggle('dark', th === 'dark'), theme)
      await p.screenshot({ path: `${out}/google-${view}-${width}-${theme}.png` })
    }
  }
  // the click leaves for Google (stopped before Google loads)
  await p.goto(APP + '/login', { waitUntil: 'networkidle0' })
  await p.setRequestInterception(true)
  let target = ''
  p.on('request', (r) => {
    if (r.isNavigationRequest() && !r.url().startsWith(APP)) { target = r.url(); r.abort() } else r.continue()
  })
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Continue with Google')).click())
  await new Promise((r) => setTimeout(r, 3000))
  const t = new URL(target || 'http://x')
  check('click: goes to Supabase › Google', t.host === 'pvvpunwxavyxfwkqxapi.supabase.co' && t.searchParams.get('provider') === 'google')
  check('click: comes back to the app', (t.searchParams.get('redirect_to') || '').startsWith(APP + '/'))
  check('click: lets the person choose the account', t.searchParams.get('prompt') === 'select_account')
  // a return with an error (e.g. the window was closed or refused): message on Log in, not "link expired"
  await p.setRequestInterception(false)
  p.removeAllListeners('request')
  await p.goto(APP + '/login', { waitUntil: 'networkidle0' })
  await p.evaluate(() => sessionStorage.setItem('hbp-v2-google', '1'))
  await p.goto(APP + '/?error=access_denied&error_code=access_denied&error_description=x#error=access_denied', { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, 1500))
  const msg = await p.evaluate(() => ({ g: document.body.innerText.includes('The Google login didn’t finish'), e: document.body.innerText.includes('expired'), url: location.href }))
  check('error return: Google message, no "expired", clean address', msg.g && !msg.e && !msg.url.includes('error'))
  await p.screenshot({ path: `${out}/google-failed-${width}.png` })
  check('no console errors', errors.length === 0)
  if (errors.length) console.log(errors.join('\n'))
  await b.close()
  process.exit(ok ? 0 : 1)
})()
