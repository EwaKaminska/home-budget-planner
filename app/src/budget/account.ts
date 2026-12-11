// Accounts on Supabase Auth (step 9 part B): register, confirm by email, log in, forgot / reset password, log out,
// and the restore screen for an account in the 30-day trash. The session is kept by Supabase in this browser.
// Until step 11 the budget, preferences and profile stay in this browser per account (keys end with ":<user id>");
// until part C the flags tourSeen / startDone stay here too (then they move to `profiles`).
import { computed, ref } from 'vue'
import type { AuthError, Session } from '@supabase/supabase-js'
import { emailLink, supabase } from '@/lib/supabase'
import { t } from '@/i18n'
import { showToast } from '@/components/toast'
import { storeKeys, switchStoreAccount } from './store'
import { profile, profileKey, switchProfileAccount } from './profile'

export interface Account {
  id: string
  email: string
  name: string
  tourSeen?: boolean // the tour ran once for this account
  startDone?: boolean // the start window (currency, money today) was saved or skipped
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

/** Saves a change to the open account (tourSeen, startDone). */
export function updateAccount(change: Partial<Pick<Account, 'tourSeen' | 'startDone'>>) {
  if (!current.value) return
  current.value = { ...current.value, ...change }
  const { tourSeen, startDone } = current.value
  localStorage.setItem(`${FLAGS_KEY}:${current.value.id}`, JSON.stringify({ tourSeen, startDone }))
}

function open(a: Account | null) {
  current.value = a
  switchStoreAccount(a?.id ?? '')
  switchProfileAccount(a?.id ?? '')
  if (!a) return
  // the profile shows the login email and name until the person changes them in Settings (part C: from the server)
  if (!profile.email) profile.email = a.email
  if (!profile.name) profile.name = a.name
  // the tour starts only in the tab where the person just logged in or opened the email link, not in other open tabs
  if (freshLogin && !a.tourSeen) sessionStorage.setItem(TOUR_KEY, a.id)
  freshLogin = false
}
/** Set by a login in this tab (form or email link); read once when the account opens. */
let freshLogin = !!emailLink.type

// Another tab changed the flags (tour seen, start window answered): take them, so its window closes here too.
window.addEventListener('storage', (e) => {
  const a = current.value
  if (a && e.key === `${FLAGS_KEY}:${a.id}`) current.value = { ...a, ...readFlags(a.id) }
})

// The prototype's local accounts (step 6b) are dropped (owner, 7 Dec 2026: no real data in them).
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
    open(null)
    phase.value = 'out'
    return
  }
  const user = session.user
  sessionEmail.value = user.email ?? ''
  if (recovering) {
    open(null)
    phase.value = 'recovery'
    return
  }
  // An account in the trash: its own profile is still readable (row level security), its data are not.
  const { data, error } = await supabase.from('profiles').select('name, deleted_at').eq('id', user.id).maybeSingle()
  if (run !== applying) return // a newer change came meanwhile
  if (!error && data?.deleted_at) {
    deletedAt.value = data.deleted_at
    open(null)
    phase.value = 'deleted'
    return
  }
  // No server answer (offline): open the app anyway, the budget is in this browser until step 11.
  const name = data?.name || (user.user_metadata?.name as string | undefined) || (user.email ?? '').split('@')[0]!
  if (current.value?.id !== user.id) open({ id: user.id, email: user.email ?? '', name, ...readFlags(user.id) })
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
  if (phase.value === 'in' && emailLink.type === 'signup') showToast(t('auth.confirmed'), undefined, 5000)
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
}

/** Creates the account; Supabase sends the confirmation email. An email that already has an account gets the same answer (privacy). */
export async function register(name: string, email: string, password: string): Promise<Problem | void> {
  const r = await call(() =>
    supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() }, emailRedirectTo: home() } }),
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
  const r = await call(() => supabase.auth.updateUser({ password }))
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

/** Logs out on this device only (other devices stay logged in). */
export async function logOut() {
  sessionStorage.removeItem(TOUR_KEY)
  recovering = false
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  await apply(null)
}

/** Delete account (Settings › Profile). Part C moves it to the server (30-day trash); for now it clears this browser's data. */
export async function deleteAccount() {
  const a = current.value
  if (!a) return
  for (const k of [...storeKeys(a.id), profileKey(a.id), `${FLAGS_KEY}:${a.id}`]) localStorage.removeItem(k)
  await logOut()
}

/** True once after login in this tab when the account hasn't seen the tour (read by the tour). */
export const tourPending = () => !!current.value && sessionStorage.getItem(TOUR_KEY) === current.value.id
export const clearTourPending = () => sessionStorage.removeItem(TOUR_KEY)
