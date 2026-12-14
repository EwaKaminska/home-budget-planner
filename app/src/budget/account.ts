// Accounts on Supabase Auth (step 9 part B): register, confirm by email, log in, forgot / reset password, log out,
// and the restore screen for an account in the 30-day trash. Step 10: "Continue with Google" (Supabase links it to an
// account with the same email); an account made by Google can set a password in Settings › Profile (owner, 11 Dec 2026). The session is kept by Supabase in this browser.
// Part C: name, email and the flags tourSeen / startDone live in `profiles` on the server; Settings › Profile changes
// the name, the email (confirmed by links to both addresses), the password, and deletes the account (30-day trash).
// Step 12: when an account opens, its budget, preferences and photo are read from the server (store.ts, server.ts);
// the app opens only after that.
import { computed, ref, watch } from 'vue'
import type { AuthError, Session } from '@supabase/supabase-js'
import { emailLink, GOOGLE_KEY, googleReturn, supabase } from '@/lib/supabase'
import { currentLanguage, t } from '@/i18n'
import { showToast } from '@/components/toast'
import { auth } from '@/auth/authState'
import { flushSaves, forgetLocalCopy, hasLocalCopy, openStoreAccount, storeKeys, unsaved } from './store'
import { profile, profileKey, switchProfileAccount } from './profile'

export interface Account {
  id: string
  email: string
  name: string
  tourSeen?: boolean // the tour ran once for this account
  startDone?: boolean // the start window (currency, money today) was saved or skipped
  google: boolean // can log in with Google
  password: boolean // has a password (can log in with the email too)
  googlePhoto?: string // the photo of the Google account (shown when there is no own photo)
}
/** A problem to show on a login screen, with an optional way out (e.g. "Send the link again"). */
export interface Problem { message: string; action?: { label: string; run: () => void } }

/** loading: reading the session · out: login screens · recovery: "Set a new password" · deleted: restore screen · in: the app */
export type Phase = 'loading' | 'out' | 'recovery' | 'deleted' | 'in'
export const phase = ref<Phase>('loading')
const current = ref<Account | null>(null)
export const account = computed(() => (phase.value === 'in' ? current.value : null))
export const loggedIn = computed(() => phase.value === 'in')
/** Email of the session (shown on "Set a new password" and the restore screen). */
export const sessionEmail = ref('')
/** When the account went to the trash (restore screen). */
export const deletedAt = ref('')
/** Set when an email link was expired or already used: Log in shows a message. */
export const linkExpired = ref(!!emailLink.error)
/** Set when the way back from Google brought no login (closed, refused): Log in shows a message. */
export const googleFailed = ref(googleReturn.failed)
/** A new login email waiting for its links to be opened (Settings › Profile shows a note). */
export const pendingEmail = ref('')

// The flags are kept in `profiles`; this browser keeps a copy (offline, and so other tabs of the account follow at once).
const FLAGS_KEY = 'hbp-v2-flags'
// The tour starts only in the tab where the person logged in (decision of step 4).
const TOUR_KEY = 'hbp-v2-tour-pending'
const readFlags = (id: string): Pick<Account, 'tourSeen' | 'startDone'> => {
  try {
    return JSON.parse(localStorage.getItem(`${FLAGS_KEY}:${id}`) || '{}')
  } catch {
    return {}
  }
}

const writeFlags = (a: Account) =>
  localStorage.setItem(`${FLAGS_KEY}:${a.id}`, JSON.stringify({ tourSeen: !!a.tourSeen, startDone: !!a.startDone }))
/** Sends the flags to the server (only ever switched on). Offline: the browser's copy sends them at the next start. */
async function sendFlags(a: Account) {
  try {
    await supabase.from('profiles').update({ tour_seen: !!a.tourSeen, start_done: !!a.startDone }).eq('id', a.id)
  } catch {
    /* offline: sent next time */
  }
}

/** Saves a change to the open account (tourSeen, startDone): in this browser at once, then on the server. */
export function updateAccount(change: Partial<Pick<Account, 'tourSeen' | 'startDone'>>) {
  if (!current.value) return
  current.value = { ...current.value, ...change }
  writeFlags(current.value)
  void sendFlags(current.value)
}

/** Opens an account's data from the server (null = logged out). No server answer: the app opens with an empty budget
 * that is never saved (part 2 adds the message), so nothing on the server is overwritten. */
async function open(a: Account | null) {
  current.value = a
  let photo: Awaited<ReturnType<typeof openStoreAccount>>
  try {
    photo = await openStoreAccount(a?.id ?? '')
  } catch (e) {
    console.error('Reading the budget failed', e)
  }
  switchProfileAccount(a?.id ?? '', photo)
  if (!a) return
  showAccount(a)
  // the tour starts only in the tab where the person just logged in or opened the email link, not in other open tabs
  if (freshLogin && !a.tourSeen) sessionStorage.setItem(TOUR_KEY, a.id)
  freshLogin = false
}
/** The header and Settings show the account's name and login email (from the server). */
function showAccount(a: Account) {
  profile.name = a.name
  profile.email = a.email
  if (a.googlePhoto) profile.googlePhoto = a.googlePhoto
  else delete profile.googlePhoto
}
/** Set by a login in this tab (form, email link or Google); read once when the account opens. */
let freshLogin = !!emailLink.type || googleReturn.ok

// Another tab changed the flags (tour seen, start window answered): take them, so its window closes here too.
window.addEventListener('storage', (e) => {
  const a = current.value
  if (a && e.key === `${FLAGS_KEY}:${a.id}`) current.value = { ...a, ...readFlags(a.id) }
})

// The prototype's local accounts (step 6b) are dropped (owner, 7 Dec 2026: no real data in them).
// Step 12 (owner, 13 Dec 2026): budgets, preferences and photos kept in this browser before are not moved: removed once.
for (const k of Object.keys(localStorage))
  if (/^hbp-v2-(budget|prefs|profile):/.test(k)) localStorage.removeItem(k)
{
  const old = localStorage.getItem('hbp-v2-accounts')
  if (old) {
    try {
      for (const id of Object.keys(JSON.parse(old))) for (const k of [...storeKeys(id), profileKey(id)]) localStorage.removeItem(k)
    } catch {
      /* not readable: just drop the list */
    }
    localStorage.removeItem('hbp-v2-accounts')
    localStorage.removeItem('hbp-v2-session')
  }
}

// ---- the session → what is shown ----

let recovering = emailLink.type === 'recovery'
let applying = 0

async function apply(session: Session | null) {
  const run = ++applying
  if (!session) {
    sessionEmail.value = ''
    await open(null)
    if (run !== applying) return
    phase.value = 'out'
    return
  }
  const user = session.user
  sessionEmail.value = user.email ?? ''
  if (recovering) {
    await open(null)
    if (run !== applying) return
    phase.value = 'recovery'
    return
  }
  // An account in the trash: its own profile is still readable (row level security), its data are not.
  // With a copy of the budget in this browser the app doesn't wait long for the server (no internet: not at all), so it
  // opens at once in a shop without signal; without a copy it waits (the budget needs the server anyway).
  const copy = hasLocalCopy(user.id)
  const noAnswer = { data: null, error: true } as const
  const { data, error } =
    copy && !navigator.onLine
      ? noAnswer
      : await Promise.race([
          supabase
            .from('profiles')
            .select('name, deleted_at, tour_seen, start_done')
            .eq('id', user.id)
            .maybeSingle()
            .then(
              (r) => r,
              () => noAnswer,
            ),
          new Promise<typeof noAnswer>((done) => setTimeout(() => done(noAnswer), copy ? 1500 : 15000)),
        ])
  if (run !== applying) return // a newer change came meanwhile
  if (!error && data?.deleted_at) {
    deletedAt.value = data.deleted_at
    await open(null)
    if (run !== applying) return
    phase.value = 'deleted'
    return
  }
  // No server answer (offline): open the app anyway (part 2 handles it).
  pendingEmail.value = user.new_email ?? ''
  const name = data?.name || (user.user_metadata?.name as string | undefined) || (user.email ?? '').split('@')[0]!
  // A flag is on when the server or this browser has it on (a flag saved offline, or by the app before part C).
  const here = readFlags(user.id)
  const providers = (user.identities ?? []).map((i) => i.provider)
  const meta = user.user_metadata ?? {}
  const a: Account = {
    id: user.id,
    email: user.email ?? '',
    name,
    tourSeen: !!(data?.tour_seen || here.tourSeen || current.value?.tourSeen),
    startDone: !!(data?.start_done || here.startDone || current.value?.startDone),
    google: providers.includes('google'),
    // an email identity has a password; an account made by Google gets the mark when it sets one (setPassword, reset)
    password: providers.includes('email') || !!meta.has_password,
    googlePhoto: providers.includes('google') ? ((meta.avatar_url || meta.picture) as string | undefined) : undefined,
  }
  writeFlags(a)
  if (data && (a.tourSeen !== data.tour_seen || a.startDone !== data.start_done)) void sendFlags(a)
  if (current.value?.id !== user.id) {
    await open(a)
    if (run !== applying) return
  } else {
    current.value = a // e.g. the email changed, or the flags came from another device
    showAccount(a)
  }
  phase.value = 'in'
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') recovering = true
  if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return // the start is read below; a refresh changes nothing shown
  // Supabase asks not to call it again inside this callback: do it right after.
  setTimeout(() => void apply(session))
})

// Start: read the remembered session (and the email link, if the page was opened from one).
void supabase.auth.getSession().then(async ({ data }) => {
  await apply(data.session)
  // a newer session change may still be on its way (then this apply stopped early): wait until something is shown
  if (phase.value === 'loading') await new Promise<void>((done) => { const stop = watch(phase, () => { stop(); done() }) })
  const inApp = phase.value === 'in'
  if (inApp && emailLink.type === 'signup') showToast(t('auth.confirmed'), undefined, 5000)
  if (inApp && emailLink.type === 'email_change') showToast(t('settings.profile.emailChanged'), undefined, 5000)
  // the first of the two email-change links: Supabase confirms it and sends no session
  if (emailLink.halfConfirmed) {
    if (inApp) showToast(t('settings.profile.emailHalf'), undefined, 8000)
    else auth.notice = t('settings.profile.emailHalf')
  }
})

// ---- actions of the login screens ----

const home = () => `${location.origin}/`
const offline = (): Problem => ({ message: t('auth.offline') })

function problemOf(e: AuthError): Problem {
  switch (e.code) {
    case 'invalid_credentials':
      return { message: t('auth.wrong') }
    case 'over_email_send_rate_limit':
      return { message: t('auth.tooManyEmails') }
    case 'over_request_rate_limit':
      return { message: t('auth.tooManyTries') }
    case 'weak_password':
      return { message: t('auth.weakPassword') }
    case 'same_password':
      return { message: t('auth.samePassword') }
  }
  if (!e.status || e.name === 'AuthRetryableFetchError') return offline()
  return { message: t('auth.serverProblem') }
}

async function call<T extends { error: AuthError | null }>(run: () => Promise<T>): Promise<T | Problem> {
  try {
    return await run()
  } catch {
    return offline()
  }
}
const isProblem = (x: unknown): x is Problem => !!x && typeof x === 'object' && 'message' in x && !('error' in x)

/** "Continue with Google": opens Google's window in this tab; Supabase brings the person back to the app logged in. */
export async function logInWithGoogle(): Promise<Problem | void> {
  if (!navigator.onLine) return offline()
  sessionStorage.setItem(GOOGLE_KEY, '1')
  const r = await call(() =>
    supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home(), queryParams: { prompt: 'select_account' } } }),
  )
  const problem = isProblem(r) ? r : r.error ? problemOf(r.error) : undefined
  if (problem) sessionStorage.removeItem(GOOGLE_KEY)
  else googleFailed.value = false
  return problem
}

export async function logIn(email: string, password: string, onUnconfirmed: () => void): Promise<Problem | void> {
  freshLogin = true
  const r = await call(() => supabase.auth.signInWithPassword({ email: email.trim(), password }))
  if (isProblem(r) || r.error) freshLogin = false
  if (isProblem(r)) return r
  if (r.error?.code === 'email_not_confirmed')
    return {
      message: t('auth.unconfirmed'),
      action: {
        label: t('auth.sendLinkAgain'),
        run: async () => {
          const p = await resendConfirmation(email)
          if (p) showToast(p.message)
          else onUnconfirmed()
        },
      },
    }
  if (r.error) return problemOf(r.error)
  linkExpired.value = false
  googleFailed.value = false
}

/** Creates the account; Supabase sends the confirmation email. An email that already has an account gets the same answer (privacy). */
export async function register(name: string, email: string, password: string): Promise<Problem | void> {
  const r = await call(() =>
    supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim(), language: currentLanguage() }, emailRedirectTo: home() } }),
  )
  if (isProblem(r)) return r
  if (r.error) return problemOf(r.error)
}

export async function resendConfirmation(email: string): Promise<Problem | void> {
  const r = await call(() => supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: home() } }))
  if (isProblem(r)) return r
  if (r.error) return problemOf(r.error)
}

/** Sends the reset link (the same answer whether the email has an account or not). */
export async function sendReset(email: string): Promise<Problem | void> {
  const r = await call(() => supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset` }))
  if (isProblem(r)) return r
  if (r.error) return problemOf(r.error)
}

/** "Set a new password" (opened by the reset link, which already logged the person in): saves it, logs out other devices, opens the app. */
export async function setNewPassword(password: string): Promise<Problem | void> {
  const r = await call(() => supabase.auth.updateUser({ password, data: { has_password: true } }))
  if (isProblem(r)) return r
  if (r.error) return problemOf(r.error)
  await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined) // owner, 11 Dec 2026
  recovering = false
  const { data } = await supabase.auth.getSession()
  await apply(data.session)
  showToast(t('auth.reset.done'), undefined, 5000)
}

/** Restore screen: takes the account out of the trash and opens the app. */
export async function restoreAccount(): Promise<Problem | void> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) return { message: t('auth.serverProblem') }
  try {
    const { error } = await supabase.from('profiles').update({ deleted_at: null }).eq('id', id)
    if (error) return { message: t('auth.serverProblem') }
  } catch {
    return offline()
  }
  await apply(data.session)
}

/** Logs out on this device only (other devices stay logged in). The changes still waiting in this browser go to the
 * server first; without internet the person stays logged in (a message says why), so nothing is lost. Then the copy
 * of the budget leaves this browser. */
export async function logOut() {
  await flushSaves()
  if (unsaved.value) return void showToast(t('sync.logoutBlocked'), undefined, 6000)
  forgetLocalCopy()
  sessionStorage.removeItem(TOUR_KEY)
  recovering = false
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  await apply(null)
}

// ---- Settings › Profile ----

/** Saves the name (shown in the header). */
export async function saveName(name: string): Promise<Problem | void> {
  const a = current.value
  if (!a) return
  try {
    const { error } = await supabase.from('profiles').update({ name: name.trim() }).eq('id', a.id)
    if (error) return { message: t('auth.serverProblem') }
  } catch {
    return offline()
  }
  current.value = { ...a, name: name.trim() }
  showAccount(current.value)
}

/** Asks to change the login email: Supabase sends a link to the current and the new address; it changes after both. */
export async function changeEmail(email: string): Promise<Problem | void> {
  const r = await call(() => supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: home() }))
  if (isProblem(r)) return r
  if (r.error?.code === 'email_exists') return { message: t('settings.profile.emailTaken') }
  if (r.error) return problemOf(r.error)
  pendingEmail.value = r.data.user?.new_email ?? email.trim()
}

/**
 * Changes the password: the current one is checked by logging in with it (step 9 decision), then the new one is saved
 * and the account's other devices are logged out (owner, 11 Dec 2026, as after a reset). `field` says where the problem goes.
 */
export async function changePassword(currentPassword: string, next: string): Promise<(Problem & { field?: 'current' | 'next' }) | void> {
  const a = current.value
  if (!a) return
  const check = await call(() => supabase.auth.signInWithPassword({ email: a.email, password: currentPassword }))
  if (isProblem(check)) return check
  if (check.error?.code === 'invalid_credentials') return { message: t('settings.profile.wrongCurrent'), field: 'current' }
  if (check.error) return problemOf(check.error)
  const r = await call(() => supabase.auth.updateUser({ password: next, data: { has_password: true } }))
  if (isProblem(r)) return r
  if (r.error) {
    const p = problemOf(r.error)
    return r.error.code === 'weak_password' || r.error.code === 'same_password' ? { ...p, field: 'next' } : p
  }
  await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined)
}

/**
 * "Set a password" for an account made by Google (owner, 11 Dec 2026): no current password to check; afterwards the
 * person can log in with the email too. Other devices stay logged in (nothing was changed, a way was added).
 */
export async function setPassword(next: string): Promise<(Problem & { field?: 'next' }) | void> {
  const a = current.value
  if (!a) return
  const r = await call(() => supabase.auth.updateUser({ password: next, data: { has_password: true } }))
  if (isProblem(r)) return r
  if (r.error) {
    const p = problemOf(r.error)
    return r.error.code === 'weak_password' ? { ...p, field: 'next' } : p
  }
  current.value = { ...a, password: true }
}

/**
 * Delete account: the profile goes to the 30-day trash on the server (its data are hidden until restored or removed),
 * then the account is logged out on every device. Its data stay on the server, so a restore brings them back.
 */
export async function deleteAccount(): Promise<Problem | void> {
  const a = current.value
  if (!a) return
  await flushSaves()
  try {
    const { error } = await supabase.from('profiles').update({ deleted_at: new Date().toISOString() }).eq('id', a.id)
    if (error) return { message: t('auth.serverProblem') }
  } catch {
    return offline()
  }
  forgetLocalCopy()
  sessionStorage.removeItem(TOUR_KEY)
  recovering = false
  await supabase.auth.signOut({ scope: 'global' }).catch(() => supabase.auth.signOut({ scope: 'local' }).catch(() => undefined))
  await apply(null)
}

/** True once after login in this tab when the account hasn't seen the tour (read by the tour). */
export const tourPending = () => !!current.value && sessionStorage.getItem(TOUR_KEY) === current.value.id
export const clearTourPending = () => sessionStorage.removeItem(TOUR_KEY)
