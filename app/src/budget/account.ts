// Accounts, simulated until step 9 (owner, 7 Dec 2026): nothing is sent, passwords are never saved,
// any email logs in. Each account has its own budget, preferences and profile in this browser (keys end with ":<id>").
// Step 9 replaces this file with Supabase Auth; the screens stay.
import { computed, ref } from 'vue'
import { LEGACY_BUDGET_KEY, storeKeys, switchStoreAccount } from './store'
import { LEGACY_PROFILE_KEY, profile, profileKey, switchProfileAccount } from './profile'

export interface Account {
  id: string
  email: string
  name: string
  google?: boolean
  tourSeen?: boolean // the tour ran once for this account
  startDone?: boolean // the start window (currency, money today) was saved or skipped
}

const ACCOUNTS_KEY = 'hbp-v2-accounts'
const SESSION_KEY = 'hbp-v2-session'
// The tour starts only in the tab where the person logged in (decision of step 4).
const TOUR_KEY = 'hbp-v2-tour-pending'

const readAccounts = (): Record<string, Account> => {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}')
  } catch {
    return {}
  }
}
const writeAccounts = (all: Record<string, Account>) => localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(all))
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const newId = () => Math.random().toString(36).slice(2, 10)

const current = ref<Account | null>(null)
export const account = computed(() => current.value)
export const loggedIn = computed(() => current.value !== null)

/** Saves a change to the open account (e.g. tourSeen). */
export function updateAccount(change: Partial<Omit<Account, 'id'>>) {
  if (!current.value) return
  const all = readAccounts()
  current.value = { ...current.value, ...change }
  all[current.value.id] = current.value
  writeAccounts(all)
}

function open(a: Account | null) {
  current.value = a
  switchStoreAccount(a?.id ?? '')
  switchProfileAccount(a?.id ?? '')
  if (a) {
    // the profile shows the login email and name until the person changes them in Settings
    if (!profile.email) profile.email = a.email
    if (!profile.name) profile.name = a.name
  }
}

/** The budget saved before login existed (step 6a) goes to the first account that logs in (owner, 7 Dec 2026). */
function claimOldData(id: string): boolean {
  const old = localStorage.getItem(LEGACY_BUDGET_KEY)
  if (!old) return false
  const [budgetKey, prefsKey] = storeKeys(id)
  localStorage.setItem(budgetKey, old)
  const oldPrefs = localStorage.getItem('hbp-v2-prefs')
  if (oldPrefs) localStorage.setItem(prefsKey, oldPrefs)
  const oldProfile = localStorage.getItem(LEGACY_PROFILE_KEY)
  if (oldProfile) localStorage.setItem(profileKey(id), oldProfile)
  localStorage.removeItem(LEGACY_BUDGET_KEY)
  localStorage.removeItem(LEGACY_PROFILE_KEY)
  return true
}

/** Finds the account for this email or makes one, then opens it in this tab. */
export function logIn(email: string, name = '', google = false) {
  const all = readAccounts()
  let a = Object.values(all).find((x) => same(x.email, email))
  if (!a) {
    a = { id: newId(), email: email.trim(), name: name.trim() || email.trim().split('@')[0]!, google }
    // an account that receives the old data already has a budget: no start window for it
    if (claimOldData(a.id)) a.startDone = true
    all[a.id] = a
    writeAccounts(all)
  }
  localStorage.setItem(SESSION_KEY, a.id)
  if (!a.tourSeen) sessionStorage.setItem(TOUR_KEY, a.id)
  open(a)
}

export function logOut() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(TOUR_KEY)
  open(null)
}

/** Delete account (Settings › Profile): removes everything this account kept in this browser. */
export function deleteAccount() {
  const a = current.value
  if (!a) return
  for (const k of [...storeKeys(a.id), profileKey(a.id)]) localStorage.removeItem(k)
  const all = readAccounts()
  delete all[a.id]
  writeAccounts(all)
  logOut()
}

/** The name an email registered with, so "Check your email" → log in keeps it. */
export const knownName = (email: string) => Object.values(readAccounts()).find((x) => same(x.email, email))?.name ?? ''

/** True once after login in this tab when the account hasn't seen the tour (read by the tour, part 2). */
export const tourPending = () => !!current.value && sessionStorage.getItem(TOUR_KEY) === current.value.id
export const clearTourPending = () => sessionStorage.removeItem(TOUR_KEY)

// A remembered session opens at once, before the first screen is drawn.
{
  const id = localStorage.getItem(SESSION_KEY)
  const a = id ? readAccounts()[id] : undefined
  if (a) open(a)
  else if (id) localStorage.removeItem(SESSION_KEY)
}
