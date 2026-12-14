// The budget of the open account (step 12 part 1): read from the server when the account opens (budget/server.ts),
// kept in memory while the app runs, and every change saved back to the server a moment later (only what changed).
// Preferences (currency, theme, view choices) live in the account's profile on the server. The demo lives only in
// memory and resets on reload. Logged out, the preferences key in this browser keeps the theme of the login screens.
import { computed, reactive, ref, watch } from 'vue'
import { isOffline, keepEmailLanguage, loadAccount, replaceAll, saveChanges, saveProfile } from './server'
import { profile, setServerPhoto } from './profile'
import { currentLanguage, setLanguage, t } from '@/i18n'
import type { Language } from '@/i18n'
import { DEMO_PL } from './demo-pl'
import { en } from '@/i18n/en'
import { pl } from '@/i18n/pl'
import demoJson from './demo-budget.json'
import type { Budget, Category, Goal, Group, Item, ItemFields, Place, Rule } from './types'
import { GROUPS, has, isInflow } from './types'
import type { Currency } from './money'
import { addDays, addMonths, dayIn, monthOf, monthsBetween, parseDate, thisMonth, today } from './dates'
import { occurrences } from './recurrence'

const BUDGET_KEY = 'hbp-v2-budget'
const PREFS_KEY = 'hbp-v2-prefs'
/** The account whose data is open ('' = logged out). Set by switchStoreAccount (budget/account.ts). */
let account = ''

// Copies plain data; structuredClone can't copy Vue's reactive objects.
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))

/** New ids are uuids, as on the server. */
export const uid = () => crypto.randomUUID()

/** Every group has a built-in category "Other" (owner, 6 Dec 2026): items of a deleted category move there by default.
 * A category already named "Other" becomes the built-in one, so there are never two. */
function withOthers(b: Budget): Budget {
  for (const g of GROUPS) {
    if (b.categories.some((c) => c.group === g && c.other)) continue
    const named = b.categories.find((c) => c.group === g && !c.month && c.name.trim().toLowerCase() === 'other')
    if (named) named.other = true
    else b.categories.push({ id: uid(), group: g, name: 'Other', other: true })
  }
  return b
}

/** Logged out: an empty budget, never saved. */
function emptyBudget(): Budget {
  return withOthers({
    version: 2,
    categories: [],
    places: [{ id: uid(), name: 'Other', groups: [...GROUPS], other: true }],
    goals: [],
    items: [],
    rules: [],
    plans: { groups: {} },
    monthPlans: {},
  })
}
/** A new account starts with a few common categories (once: `ui.seeded` in the profile), in its language. */
const STARTER: [Group, 'salary' | 'groceries' | 'eatingOut' | 'rent' | 'loan' | 'emergency'][] = [
  ['income', 'salary'],
  ['expenses', 'groceries'],
  ['expenses', 'eatingOut'],
  ['bills', 'rent'],
  ['debt', 'loan'],
  ['savings', 'emergency'],
]
/** The built-in "Other" category and place show in the app's language ("Inne"); on the server they stay "Other". */
function nameOthers(b: Budget) {
  const name = t('names.other')
  for (const x of [...b.categories, ...b.places]) if (x.other && x.name !== name) x.name = name
  return b
}
/** Starter categories still under their first name follow the account's language (owner, 13 Dec 2026): "Groceries"
 * ↔ "Spożywcze". A renamed one is the person's own text and stays; so does one whose new name is already taken. */
function nameStarters(b: Budget, lang: Language): boolean {
  let changed = false
  const names = { en: en.names.starter, pl: pl.names.starter }
  for (const c of b.categories) {
    if (c.other || c.month) continue
    const hit = STARTER.find(([g, k]) => g === c.group && (names.en[k] === c.name || names.pl[k] === c.name))
    if (!hit) continue
    const name = names[lang][hit[1]]
    if (name === c.name || b.categories.some((x) => x.group === c.group && !x.month && x.name === name)) continue
    c.name = name
    changed = true
  }
  return changed
}
/** The demo's texts in the app's language (owner, 13 Dec 2026). */
function translateDemo(b: Budget): Budget {
  if (currentLanguage() !== 'pl') return b
  const tr = (s: string) => DEMO_PL[s] ?? s
  for (const x of [...b.categories, ...b.places, ...b.goals]) x.name = tr(x.name)
  for (const i of [...b.items, ...b.rules.map((r) => r.template)]) {
    i.title = tr(i.title)
    if (i.note) i.note = tr(i.note)
  }
  return b
}

/** The demo, moved in time so its "current" month is today's month. */
function demoBudget(): Budget {
  const src = nameOthers(translateDemo(withOthers(clone(demoJson) as Budget)))
  const shift = monthsBetween(src.anchorMonth ?? thisMonth(), thisMonth())
  if (!shift) return src
  const moveDate = (d: string) => dayIn(addMonths(monthOf(d), shift), parseDate(d).getDate())
  const moveMonth = (m: string) => addMonths(m, shift)
  const now = today()
  src.items.forEach((i) => {
    i.date = moveDate(i.date)
    i.done = i.date <= now
  })
  src.rules.forEach((r) => {
    r.start = moveDate(r.start)
    if (r.until) r.until = moveDate(r.until)
    r.done = r.done.map(moveDate)
  })
  src.categories.forEach((c) => c.month && (c.month = moveMonth(c.month)))
  src.goals.forEach((g) => g.deadline && (g.deadline = moveDate(g.deadline)))
  src.monthPlans = Object.fromEntries(Object.entries(src.monthPlans).map(([m, p]) => [moveMonth(m), p]))
  if (src.openings) src.openings = Object.fromEntries(Object.entries(src.openings).map(([m, v]) => [moveMonth(m), v]))
  return src
}


// ---------- preferences (saved at once) ----------
export type ThemeChoice = 'light' | 'dark' | 'system'
/** Chart box views (owner, 6 Dec 2026: charts only; the Plan table moved into the sections as "Categories"). */
export type ChartView = 'structure' | 'balance'
/** What a group section shows: its items, or one row per category with plans (owner, 6 Dec 2026). */
export type SectionView = 'items' | 'categories'
/** Structure chart: what it counts (owner, 6 Dec 2026). Total = paid + to pay, as the Total column and section headers. */
export type StructureScope = 'paid' | 'total'
interface Prefs {
  theme: ThemeChoice // default, set in Settings (per account)
  language?: Language // the account's language (Settings › Preferences); logged out: see i18n/index.ts
  chartNow?: ChartView
  currency: Currency
  sectionView: Partial<Record<Group, SectionView>> // remembered per section; default items
  structureScope?: StructureScope // Structure chart: Paid only or Total (paid + to pay); default Total
}
const prefsDefault: Prefs = { theme: 'system', currency: 'PLN', sectionView: {} }
/** Logged out: the preferences kept in this browser (only the theme matters on the login screens). */
const readPrefs = (): Prefs => {
  let saved = {}
  try {
    saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')
  } catch {
    /* broken: defaults */
  }
  const p = { ...prefsDefault, sectionView: {}, ...saved }
  // settings that no longer exist
  for (const k of ['chartDefault', 'planFolded', 'themeNow']) delete (p as unknown as Record<string, unknown>)[k]
  if (p.chartNow !== 'balance') p.chartNow = 'structure'
  return p
}
// The header's light/dark button (owner, 7 Dec 2026): one choice for this browser, the same on the login screens and
// inside the app, whoever is logged in. Older versions kept it in the preferences: taken from there once.
const THEME_KEY = 'hbp-v2-theme-now'
type ThemeNow = 'light' | 'dark'
const oldThemeNow = (JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as { themeNow?: ThemeNow }).themeNow
const themeNow = ref<ThemeNow | undefined>((localStorage.getItem(THEME_KEY) as ThemeNow | null) ?? oldThemeNow)
watch(themeNow, (v) => (v ? localStorage.setItem(THEME_KEY, v) : localStorage.removeItem(THEME_KEY)), { immediate: true })
/** Settings › Theme: choosing a default drops the button's choice, so it shows at once. */
export const clearThemeNow = () => (themeNow.value = undefined)

export const prefs = reactive<Prefs>(readPrefs())
const setPrefs = (next: Prefs) => {
  for (const k of Object.keys(prefs)) delete (prefs as unknown as Record<string, unknown>)[k]
  Object.assign(prefs, next)
}
/** Preferences of an account, from its profile on the server. */
const prefsOf = (p: { currency: string; theme: string; language: string; ui: Record<string, unknown> }): Prefs => {
  const ui = p.ui as Partial<Prefs>
  return {
    theme: p.theme as ThemeChoice,
    language: p.language === 'en' ? 'en' : 'pl',
    currency: p.currency as Currency,
    sectionView: { ...(ui.sectionView ?? {}) },
    chartNow: ui.chartNow === 'balance' ? 'balance' : 'structure',
    ...(ui.structureScope ? { structureScope: ui.structureScope } : {}),
  }
}
// what the profile's `ui` holds besides the view choices (e.g. `seeded`): kept as it is
let uiOther: Record<string, unknown> = {}
const uiOf = (): Record<string, unknown> => ({
  ...uiOther,
  sectionView: prefs.sectionView,
  chartNow: prefs.chartNow,
  ...(prefs.structureScope ? { structureScope: prefs.structureScope } : {}),
})
// The account's language (Settings › Preferences, or read from the server) is shown at once and kept in this browser.
watch(
  () => prefs.language,
  (l) => {
    if (account && l && l !== currentLanguage()) setLanguage(l)
    if (account && loaded && l) void keepEmailLanguage(l)
  },
)
// Another language: the built-in "Other" and the demo follow it (the demo is made again; its changes are dropped).
watch(currentLanguage, (l) => {
  nameOthers(mine.value)
  if (account && loaded) nameStarters(mine.value, l) // saved like any change
  if (saved) nameOthers(saved)
  if (demo.value) demo.value = demoBudget()
})

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const systemIsDark = ref(systemDark.matches)
systemDark.addEventListener('change', (e) => (systemIsDark.value = e.matches))
export const isDark = computed(() =>
  themeNow.value ? themeNow.value === 'dark' : prefs.theme === 'dark' || (prefs.theme === 'system' && systemIsDark.value),
)
watch(isDark, (dark) => document.documentElement.classList.toggle('dark', dark), { immediate: true })
export const toggleTheme = () => (themeNow.value = isDark.value ? 'light' : 'dark')
export const chartView = computed({
  get: () => prefs.chartNow ?? 'structure',
  set: (v: ChartView) => (prefs.chartNow = v),
})

// ---------- budget state ----------
const mine = ref<Budget>(emptyBudget())
const demo = ref<Budget | null>(null)
export const demoMode = computed(() => demo.value !== null)
export const budget = computed<Budget>(() => demo.value ?? mine.value)

// ---------- saving to the server (step 12 parts 1 and 2) ----------
// Every change is kept at once in this browser (`hbp-v2-cache:<id>`: the budget, the last version the server has, the
// preferences) and sent to the server a moment later. No internet: the changes wait in the copy, also after the tab is
// closed, and go when the connection is back (owner, 13 Dec 2026). Another tab of this browser follows the copy at once;
// the server's version is read again when the person comes back to the app (tab shown, connection back).
const CACHE_KEY = 'hbp-v2-cache'
/** The open account's budget was read (server or copy): only then are changes saved (never an empty one over it). */
let loaded = false
/** The last version the server has. */
let saved: Budget | null = null
let replaceNext = false
let prefsDirty = false
/** The preferences as last read or saved, so a change from the server or another tab isn't sent back. */
let prefsSeen = ''
let saving: Promise<void> | null = null
let again = false
let saveTimer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined
/** online · offline (no internet: changes wait in this browser) · failed (the server had a problem: tried again). */
export const connection = ref<'online' | 'offline' | 'failed'>(navigator.onLine ? 'online' : 'offline')
/** Changes in this browser the server doesn't have yet. */
export const unsaved = ref(false)
/** No internet and no copy in this browser: the budget shows when the connection is back. */
export const waitingForData = ref(false)
/** Kept for the checks of part 1: a save failed. */
export const saveFailed = computed(() => connection.value !== 'online' && unsaved.value)

const cacheKey = (id = account) => `${CACHE_KEY}:${id}`
const prefsNow = () => JSON.stringify({ currency: prefs.currency, theme: prefs.theme, language: prefs.language, ui: uiOf() })
interface Cache {
  budget: Budget
  saved: Budget
  replace: boolean
  prefs: Prefs
  prefsDirty: boolean
  uiOther: Record<string, unknown>
  photo?: string
  noGooglePhoto?: boolean
}
let photoSeen: { photo?: string; noGooglePhoto?: boolean } = {}
// Settings › Profile saved a photo: the copy in this browser keeps it too
watch(
  () => [profile.photo, profile.noGooglePhoto],
  () => {
    if (!loaded) return
    photoSeen = { photo: profile.photo, noGooglePhoto: profile.noGooglePhoto }
    writeCache()
  },
)
let cacheText = ''
function writeCache() {
  if (!account || !loaded || !saved) return
  unsaved.value = replaceNext || prefsDirty || JSON.stringify(saved) !== JSON.stringify(mine.value)
  const c: Cache = { budget: mine.value, saved, replace: replaceNext, prefs, prefsDirty, uiOther, ...photoSeen }
  const text = JSON.stringify(c)
  if (text === cacheText) return
  cacheText = text
  try {
    localStorage.setItem(cacheKey(), text)
  } catch {
    /* the browser's storage is full: the server still gets the changes while online */
  }
}
const readCache = (id: string): Cache | null => {
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null') as Cache | null
    return c?.budget?.version === 2 && c.saved ? c : null
  } catch {
    return null
  }
}
/** Is there a copy of this account's budget in this browser? */
export const hasLocalCopy = (id: string) => !!readCache(id)
/** Log out, Delete account: the copy of the budget leaves this browser (someone else's computer). */
export function forgetLocalCopy() {
  if (account) localStorage.removeItem(cacheKey())
  cacheText = ''
}

watch(
  mine,
  () => {
    if (!account || !loaded) return
    writeCache()
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void flushSaves(), 150)
  },
  { deep: true },
)
watch(
  prefs,
  () => {
    if (!account) return localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    if (!loaded || prefsNow() === prefsSeen) return
    prefsSeen = prefsNow()
    prefsDirty = true
    writeCache()
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void flushSaves(), 300)
  },
  { deep: true },
)

/** Sends what changed since the last save (also before logging out). Problems: the changes stay in this browser and
 * are tried again (connection back, coming back to the app, every 30 s). */
export async function flushSaves(): Promise<void> {
  clearTimeout(saveTimer)
  clearTimeout(retryTimer)
  if (!account || !loaded || !saved) return
  if (saving) {
    again = true
    return saving
  }
  const id = account
  const next = clone(mine.value)
  const replace = replaceNext
  const sendPrefs = prefsDirty
  const prefsChange = { currency: prefs.currency, theme: prefs.theme, ...(prefs.language ? { language: prefs.language } : {}), ui: clone(uiOf()) }
  replaceNext = false
  prefsDirty = false
  let skipped = 0
  saving = (async () => {
    if (replace) await replaceAll(next, id)
    else skipped = (await saveChanges(saved!, next, id)).skipped
    if (account === id) saved = next
    if (sendPrefs) await saveProfile(id, prefsChange)
  })().then(
    () => {
      connection.value = 'online'
      writeCache()
      // another device made a repeating item first: take the server's version
      if (skipped) void refresh()
    },
    (e) => {
      if (account !== id) return
      if (replace) replaceNext = true
      if (sendPrefs) prefsDirty = true
      connection.value = isOffline(e) ? 'offline' : 'failed'
      if (connection.value === 'failed') console.error('Saving failed: ' + (e instanceof Error ? e.message : JSON.stringify(e)))
      writeCache()
      retryTimer = setTimeout(() => void flushSaves(), 30000)
    },
  )
  await saving
  saving = null
  if (again) {
    again = false
    await flushSaves()
  }
}

/** Shows what the server sent (first open, or the fresh version when coming back). */
function takeServer(data: Awaited<ReturnType<typeof loadAccount>>) {
  uiOther = Object.fromEntries(Object.entries(data.profile.ui).filter(([k]) => !['sectionView', 'chartNow', 'structureScope'].includes(k)))
  const b = data.budget
  saved = clone(b)
  const seed = !uiOther.seeded && !b.items.length && b.categories.every((c) => c.other)
  if (seed) {
    for (const [group, key] of STARTER) b.categories.push({ id: uid(), group, name: t(`names.starter.${key}`) })
    uiOther.seeded = true
  }
  nameOthers(saved)
  const next = nameOthers(withOthers(b))
  // starter categories in the account's language (the rename is saved: `saved` keeps the server's names)
  const lang = seed ? currentLanguage() : prefsOf(data.profile).language ?? currentLanguage()
  const renamed = !seed && nameStarters(next, lang)
  if (JSON.stringify(next) !== JSON.stringify(mine.value)) {
    mine.value = next
    undoCopy = null
  }
  setPrefs(prefsOf(data.profile))
  // a new account starts in the language shown when it registered (owner, 13 Dec 2026)
  if (seed) prefs.language = currentLanguage()
  prefsSeen = prefsNow()
  prefsDirty = seed // the seeded mark (and the language) go to the server
  photoSeen = { photo: data.profile.photo, noGooglePhoto: data.profile.noGooglePhoto }
  setServerPhoto(photoSeen)
  loaded = true
  if (prefs.language) void keepEmailLanguage(prefs.language) // Supabase's emails in the account's language
  waitingForData.value = false
  connection.value = 'online'
  writeCache()
  if (seed || renamed) void flushSaves()
}

let refreshing = false
/** Coming back to the app (tab shown, connection back): first the waiting changes go, then the server's version is
 * read and shown, unless something was changed meanwhile. */
export async function refresh() {
  if (!account || refreshing) return
  const id = account
  refreshing = true
  try {
    if (loaded) {
      await flushSaves()
      if (unsaved.value) return // still can't save: keep this browser's version
    }
    const before = JSON.stringify(mine.value)
    const data = await loadAccount(id)
    if (account !== id || (loaded && JSON.stringify(mine.value) !== before)) return
    takeServer(data)
  } catch (e) {
    if (account === id) connection.value = isOffline(e) ? 'offline' : 'failed'
  } finally {
    refreshing = false
  }
}
let lastRefresh = 0
const comeBack = () => {
  if (document.visibilityState !== 'visible' || Date.now() - lastRefresh < 3000) return
  lastRefresh = Date.now()
  void refresh()
}
document.addEventListener('visibilitychange', comeBack)
window.addEventListener('focus', comeBack)
window.addEventListener('online', () => {
  lastRefresh = Date.now()
  void refresh()
})
window.addEventListener('offline', () => (connection.value = 'offline'))
// Another tab of this browser changed the budget or the preferences: take its version (the tabs never overwrite
// each other; owner's bug, 11 Dec 2026: an email link opens a new tab while the old one stays open).
window.addEventListener('storage', (e) => {
  if (!account || e.key !== cacheKey() || !e.newValue) return
  const c = readCache(account)
  if (!c) return
  cacheText = e.newValue
  saved = c.saved
  replaceNext = c.replace
  prefsDirty = c.prefsDirty
  uiOther = c.uiOther ?? {}
  mine.value = c.budget
  setPrefs(c.prefs)
  prefsSeen = prefsNow()
  photoSeen = { photo: c.photo, noGooglePhoto: c.noGooglePhoto }
  setServerPhoto(photoSeen)
  loaded = true
  waitingForData.value = false
})

/** Opens an account ('' = logged out: an empty budget, nothing saved). With a copy in this browser the app opens at
 * once and the server's version follows; without one it waits for the server. No internet and no copy: an empty
 * budget that is never saved, and `waitingForData` (the budget comes when the connection is back). Logging out keeps
 * the account's default theme on the login screens, so the look doesn't jump. */
export async function openStoreAccount(id: string): Promise<{ photo?: string; noGooglePhoto?: boolean } | undefined> {
  const theme = prefs.theme
  loaded = false
  saved = null
  demo.value = null
  undoCopy = null
  replaceNext = prefsDirty = false
  cacheText = ''
  waitingForData.value = false
  clearTimeout(retryTimer)
  account = id
  if (!id) {
    mine.value = emptyBudget()
    setPrefs(readPrefs())
    prefs.theme = theme
    unsaved.value = false
    return
  }
  const c = readCache(id)
  if (c) {
    cacheText = localStorage.getItem(cacheKey()) ?? ''
    saved = c.saved
    replaceNext = c.replace
    prefsDirty = c.prefsDirty
    uiOther = c.uiOther ?? {}
    mine.value = c.budget
    setPrefs(c.prefs)
    prefsSeen = prefsNow()
    photoSeen = { photo: c.photo, noGooglePhoto: c.noGooglePhoto }
    loaded = true
    writeCache()
    void refresh()
    return photoSeen
  }
  try {
    const data = await loadAccount(id)
    if (account !== id) return
    takeServer(data)
    return photoSeen
  } catch (e) {
    if (!isOffline(e)) throw e
    mine.value = emptyBudget()
    waitingForData.value = true
    connection.value = 'offline'
    return
  }
}
/** The account whose data is open ('' = none). */
export const storeAccount = () => account
/** Keys of one account in this browser before step 12 (budget and preferences): removed once (owner, 13 Dec 2026). */
export const storeKeys = (id: string) => [`${BUDGET_KEY}:${id}`, `${PREFS_KEY}:${id}`]

export function openDemo() {
  demo.value = demoBudget()
}
export function closeDemo() {
  demo.value = null
}
export const hasAnyItems = computed(() => budget.value.items.length > 0)

// Undo: a copy of the whole budget before a change.
let undoCopy: { budget: Budget; demo: boolean } | null = null
function remember() {
  undoCopy = { budget: clone(budget.value), demo: demoMode.value }
}
export function undo() {
  if (!undoCopy || undoCopy.demo !== demoMode.value) return
  if (undoCopy.demo) demo.value = undoCopy.budget
  else mine.value = undoCopy.budget
  undoCopy = null
}

// ---------- lookups ----------
export const categoryById = (id?: string) => budget.value.categories.find((c) => c.id === id)
export const placeById = (id?: string) => budget.value.places.find((p) => p.id === id)
export const goalById = (id?: string) => budget.value.goals.find((g) => g.id === id)
export const ruleById = (id?: string) => budget.value.rules.find((r) => r.id === id)
export const otherPlace = () => budget.value.places.find((p) => p.other)!

/** Categories that can be picked in a group in a month: general ones plus that month's own. */
export const categoriesFor = (group: Group, month: string) =>
  budget.value.categories.filter((c) => c.group === group && (!c.month || c.month === month))
export const placesFor = (group: Group) => budget.value.places.filter((p) => p.other || p.groups.includes(group))

export const itemsIn = (month: string) =>
  budget.value.items.filter((i) => monthOf(i.date) === month).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))

// ---------- totals ----------
/** Sums of one month. Top level = all items (Paid + To pay); `done` = Paid / Received only. */
export interface Sums {
  income: number
  expenses: number
  bills: number
  debt: number
  deposits: number
  withdrawals: number
  everyday: number // withdrawals marked "everyday spending"
  savingsNet: number
}
export interface MonthTotals extends Sums {
  done: Sums
  opening: number // money at the start of the month
  balanceNow: number // opening + what came in − what went out, so far
  forecast: number // opening + all items: the expected end of the month
}
/** Savings have no status (owner, 6 Dec 2026): a deposit or withdrawal counts as done on its date (likely a standing
 * transfer), so a future one is still to come. */
export const isDone = (i: Item) => (has(i.group, 'status') ? i.done : i.date <= today())
const zero = (): Sums => ({ income: 0, expenses: 0, bills: 0, debt: 0, deposits: 0, withdrawals: 0, everyday: 0, savingsNet: 0 })
export function totals(month: string): MonthTotals {
  const start = openingOf(month).value
  const t: MonthTotals = { ...zero(), done: zero(), opening: start, balanceNow: start, forecast: start }
  for (const i of itemsIn(month)) {
    const add = (s: Sums) => {
      if (i.group === 'savings') {
        if (i.direction === 'withdrawal') {
          s.withdrawals += i.amount
          if (i.purpose === 'everyday') s.everyday += i.amount
        }
        else s.deposits += i.amount
      } else s[i.group] += i.amount
    }
    add(t)
    const done = isDone(i)
    if (done) add(t.done)
    const signed = isInflow(i) ? i.amount : -i.amount
    t.forecast += signed
    if (done) t.balanceNow += signed
  }
  t.savingsNet = t.deposits - t.withdrawals
  t.done.savingsNet = t.done.deposits - t.done.withdrawals
  return t
}
/** "Still to pay" card (owner, 6 Dec 2026): unpaid Expenses, Bills and Debt (groups with a status, money going out).
 * `sum` = this month only, as the tiles. In the current month the list also holds unpaid items of earlier months. */
export function stillToPay(month: string) {
  const now = today()
  const open = (i: Item) => has(i.group, 'status') && !isInflow(i) && !i.done
  const mine = itemsIn(month).filter(open)
  const earlier =
    month === thisMonth()
      ? budget.value.items.filter((i) => open(i) && monthOf(i.date) < month).sort((a, b) => a.date.localeCompare(b.date))
      : []
  const all = [...earlier, ...mine]
  return {
    sum: mine.reduce((s, i) => s + i.amount, 0),
    hasEarlier: earlier.length > 0,
    overdue: all.filter((i) => i.date < now),
    upcoming: all.filter((i) => i.date >= now),
  }
}

// ---------- start of month ----------
/** Net change of a month with all its items (the end-of-month forecast without the start). */
function netOf(month: string) {
  return itemsIn(month).reduce((s, i) => s + (isInflow(i) ? i.amount : -i.amount), 0)
}
/** Money at the start of a month (owner, 6 Dec 2026): carried over from the end of the month before, unless the person
 * corrected it to match the bank. `carried` is the carried-over value, also when a correction is set. */
export function openingOf(month: string): { value: number; own: boolean; carried: number } {
  const openings = budget.value.openings ?? {}
  const earlier = [...budget.value.items.map((i) => monthOf(i.date)), ...Object.keys(openings)].filter((m) => m < month).sort()
  let carried = 0
  for (let m = earlier[0]; m && m < month; m = addMonths(m, 1)) carried = (openings[m] ?? carried) + netOf(m)
  const own = openings[month]
  return own === undefined ? { value: carried, own: false, carried } : { value: own, own: true, carried }
}
/** Correct the start of a month; undefined = back to the carried-over value. */
export function setOpening(month: string, value: number | undefined) {
  const openings = (budget.value.openings ??= {})
  if (value === undefined) delete openings[month]
  else openings[month] = value
}

/** Amount that counts against a group plan. Savings: deposits only; withdrawals are separate (owner, 6 Dec 2026). */
export const groupUsed = (tot: MonthTotals, g: Group) => (g === 'savings' ? tot.deposits : tot[g])
export const categoryUsed = (month: string, categoryId: string, doneOnly = false) =>
  itemsIn(month)
    .filter((i) => i.categoryId === categoryId && (!doneOnly || isDone(i)))
    .reduce((s, i) => s + (i.group === 'savings' && i.direction === 'withdrawal' ? 0 : i.amount), 0) // savings: deposits only

// ---------- plans ----------
export function categoryPlan(month: string, c: Category): { value?: number; own: boolean } {
  if (!has(c.group, 'plan')) return { own: false } // stored plans of a group without plans are kept, just not used
  const m = budget.value.monthPlans[month]?.categories
  if (m && c.id in m) return { value: m[c.id] ?? undefined, own: true }
  return { value: c.plan, own: false }
}
export function groupPlan(month: string, g: Group): { value?: number; own: boolean; fromCategories: boolean } {
  if (!has(g, 'plan')) return { own: false, fromCategories: false }
  const m = budget.value.monthPlans[month]?.groups
  if (m && g in m) return { value: m[g] ?? undefined, own: true, fromCategories: false }
  const def = budget.value.plans.groups[g]
  if (def !== undefined) return { value: def, own: false, fromCategories: false }
  const sum = categoriesFor(g, month).reduce((s, c) => s + (categoryPlan(month, c).value ?? 0), 0)
  return { value: sum || undefined, own: false, fromCategories: sum > 0 }
}
/** Change a plan for one month only. undefined = back to the default. */
export function setMonthPlan(month: string, target: { group: Group } | { categoryId: string }, value: number | null | undefined) {
  const plans = (budget.value.monthPlans[month] ??= {})
  if ('group' in target) {
    plans.groups ??= {}
    if (value === undefined) delete plans.groups[target.group]
    else plans.groups[target.group] = value
  } else {
    plans.categories ??= {}
    if (value === undefined) delete plans.categories[target.categoryId]
    else plans.categories[target.categoryId] = value
  }
}
/** Categories shown in a month: with items or a plan there. */
export const visibleCategories = (group: Group, month: string) => {
  const used = new Set(itemsIn(month).map((i) => i.categoryId))
  return categoriesFor(group, month).filter((c) => used.has(c.id) || (categoryPlan(month, c).value ?? 0) > 0)
}

// ---------- adding values from a picker ----------
export function addCategory(group: Group, name: string, month?: string): Category {
  const c: Category = { id: uid(), group, name: name.trim(), ...(month ? { month } : {}) }
  budget.value.categories.push(c)
  return c
}
export function addPlace(group: Group, name: string): Place {
  const p: Place = { id: uid(), name: name.trim(), groups: [group] }
  budget.value.places.push(p)
  return p
}
export function addGoal(name: string): Goal {
  const g: Goal = { id: uid(), name: name.trim() }
  budget.value.goals.push(g)
  return g
}

// ---------- repeating items ----------
/** Creates the month's repeating items. Only for the current and future months, never in the past. */
export function ensureMonth(month: string) {
  if (month < thisMonth()) return
  for (const rule of budget.value.rules) {
    for (const date of occurrences(rule, month)) {
      if (rule.done.includes(date)) continue
      rule.done.push(date)
      budget.value.items.push({ ...clone(rule.template), id: uid(), date, done: false, ruleId: rule.id, ruleDate: date })
    }
  }
}

// ---------- items ----------
export type Scope = 'one' | 'future'
export interface Draft extends ItemFields {
  date: string
  done: boolean
  repeat?: Rule['repeat'] | null
  until?: string
}
const fieldsOf = (d: Draft): ItemFields => {
  const f: ItemFields = { group: d.group, title: d.title.trim(), categoryId: d.categoryId, placeId: d.placeId, amount: d.amount }
  if (d.formula) f.formula = d.formula
  if (has(d.group, 'direction')) f.direction = d.direction ?? 'deposit'
  if (f.direction === 'withdrawal') f.purpose = d.purpose ?? 'planned'
  if (d.goalId) f.goalId = d.goalId
  if (d.note?.trim()) f.note = d.note.trim()
  if (d.accountId) f.accountId = d.accountId
  return f
}

export function addItem(d: Draft): Item {
  const item: Item = { ...fieldsOf(d), id: uid(), date: d.date, done: d.done }
  if (d.repeat) {
    const rule: Rule = { id: uid(), start: d.date, repeat: d.repeat, template: fieldsOf(d), done: [d.date] }
    if (d.until) rule.until = d.until
    budget.value.rules.push(rule)
    item.ruleId = rule.id
    item.ruleDate = d.date
  }
  budget.value.items.push(item)
  if (d.repeat) ensureMonth(monthOf(d.date) < thisMonth() ? thisMonth() : monthOf(d.date))
  return item
}

/** Ends a rule before a date and removes its not-yet-paid items from that date on (except keepId). */
function endRule(rule: Rule, from: string, keepId?: string) {
  rule.until = addDays(from, -1)
  budget.value.items = budget.value.items.filter((i) => !(i.ruleId === rule.id && i.date >= from && !i.done && i.id !== keepId))
}

export function updateItem(id: string, d: Draft, scope: Scope = 'one') {
  const item = budget.value.items.find((i) => i.id === id)
  if (!item) return
  remember()
  const rule = ruleById(item.ruleId)
  const fields = fieldsOf(d)
  const from = item.date
  // replace the item's fields
  for (const key of ['formula', 'direction', 'purpose', 'goalId', 'note', 'accountId'] as const) delete item[key]
  Object.assign(item, fields, { date: d.date, done: d.done })

  if (!rule) {
    if (d.repeat) {
      // a plain item that starts repeating
      const r: Rule = { id: uid(), start: item.date, repeat: d.repeat, template: fields, done: [item.date] }
      if (d.until) r.until = d.until
      budget.value.rules.push(r)
      item.ruleId = r.id
      item.ruleDate = item.date
      ensureMonth(monthOf(item.date) < thisMonth() ? thisMonth() : monthOf(item.date))
    }
    return
  }
  if (scope === 'one') {
    if (!d.repeat) {
      // "stop repeating" for this one only: it leaves the series
      delete item.ruleId
      delete item.ruleDate
    }
    return
  }
  // This and all future ones: the old rule ends here; a new rule (if still repeating) starts at this item.
  endRule(rule, from, item.id)
  if (d.repeat) {
    const r: Rule = { id: uid(), start: item.date, repeat: d.repeat, template: fields, done: [item.date] }
    if (d.until) r.until = d.until
    budget.value.rules.push(r)
    item.ruleId = r.id
    item.ruleDate = item.date
    // future months that were already opened get the new items again
    const opened = new Set(budget.value.items.filter((i) => i.date > item.date).map((i) => monthOf(i.date)))
    opened.add(monthOf(item.date))
    for (const m of [...opened].sort()) ensureMonth(m)
  } else {
    delete item.ruleId
    delete item.ruleDate
  }
}

export function deleteItem(id: string, scope: Scope = 'one') {
  const item = budget.value.items.find((i) => i.id === id)
  if (!item) return
  remember()
  const rule = ruleById(item.ruleId)
  budget.value.items = budget.value.items.filter((i) => i.id !== id)
  if (rule && scope === 'future') endRule(rule, item.date)
}

/** Paid / Received: the date becomes today (the payment date counts). Returns the new month if it moved. */
export function toggleDone(id: string): { done: boolean; movedTo?: string } {
  const item = budget.value.items.find((i) => i.id === id)!
  remember()
  if (item.done) {
    item.done = false
    return { done: false }
  }
  const before = monthOf(item.date)
  item.done = true
  item.date = today()
  const after = monthOf(item.date)
  return { done: true, movedTo: after !== before ? after : undefined }
}

/** Copies a month into another: items as To pay on the same day; repeating items skipped; one-month plans too. */
export function copyMonth(from: string, to: string): number {
  remember()
  const src = itemsIn(from).filter((i) => !i.ruleId)
  for (const i of src) {
    const copy: Item = { ...clone(i), id: uid(), date: dayIn(to, parseDate(i.date).getDate()), done: false }
    delete copy.ruleId
    delete copy.ruleDate
    budget.value.items.push(copy)
  }
  const plan = budget.value.monthPlans[from]
  if (plan) budget.value.monthPlans[to] = clone(plan)
  return src.length
}

/** Months that have items, newest first (for "Copy from"). */
export const monthsWithItems = computed(() =>
  [...new Set(budget.value.items.map((i) => monthOf(i.date)))].sort().reverse(),
)

// ---------- Settings (step 6a part 2) ----------
export const otherCategory = (g: Group) => budget.value.categories.find((c) => c.group === g && c.other)!
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()
/** A name already used by another value in the same list (categories: in the same group). */
export const categoryNameTaken = (group: Group, name: string, exceptId?: string) =>
  budget.value.categories.some((c) => c.group === group && c.id !== exceptId && sameName(c.name, name))
export const placeNameTaken = (name: string, exceptId?: string) =>
  budget.value.places.some((p) => p.id !== exceptId && sameName(p.name, name))
export const goalNameTaken = (name: string, exceptId?: string) =>
  budget.value.goals.some((g) => g.id !== exceptId && sameName(g.name, name))

type UseKey = 'categoryId' | 'placeId' | 'goalId'
/** How many items (in any month) and repeating rules use a category, place or goal. */
export function usage(key: UseKey, id: string) {
  return {
    items: budget.value.items.filter((i) => i[key] === id).length,
    rules: budget.value.rules.filter((r) => r.template[key] === id && !ruleEnded(r)).length,
  }
}
const ruleEnded = (r: Rule) => !!r.until && r.until < today()
/** Moves items and repeating rules from one value to another (undefined = none, goals only). */
function moveUses(key: UseKey, from: string, to: string | undefined) {
  const set = (x: ItemFields) => {
    if (to === undefined) delete x[key]
    else x[key] = to
  }
  budget.value.items.forEach((i) => i[key] === from && set(i))
  budget.value.rules.forEach((r) => r.template[key] === from && set(r.template))
}

export function renameCategory(id: string, name: string) {
  const c = categoryById(id)
  if (c && !c.other) c.name = name.trim()
}
/** Default monthly plan of a category (Settings); undefined = no plan. */
export function setCategoryDefaultPlan(id: string, value: number | undefined) {
  const c = categoryById(id)
  if (!c) return
  if (value === undefined) delete c.plan
  else c.plan = value
}
/** Default monthly plan of a whole group (Settings); undefined = the sum of its category plans. */
export function setGroupDefaultPlan(g: Group, value: number | undefined) {
  if (value === undefined) delete budget.value.plans.groups[g]
  else budget.value.plans.groups[g] = value
}
/** "Use in every month": a one-month category becomes general. */
export function makeGeneral(id: string) {
  const c = categoryById(id)
  if (c) delete c.month
}
/** Does a category have a plan anywhere (default or any month)? */
export const categoryHasPlan = (c: Category) =>
  has(c.group, 'plan') &&
  ((c.plan ?? 0) > 0 || Object.values(budget.value.monthPlans).some((p) => (p.categories?.[c.id] ?? 0) > 0))

/** Deletes a category; its items and repeating rules move to another one of the same group (owner, 6 Dec 2026).
 * movePlan (default on, owner, 6 Dec 2026): its plan is added to the target's plan in every month, so the group's
 * planned total stays the same. Otherwise its plans are dropped. Can be undone. */
export function deleteCategory(id: string, moveTo?: string, movePlan = true) {
  const c = categoryById(id)
  if (!c || c.other) return
  remember()
  const target = categoryById(moveTo ?? otherCategory(c.group).id)!
  moveUses('categoryId', id, target.id)
  if (movePlan && has(c.group, 'plan')) addPlanTo(c, target)
  for (const p of Object.values(budget.value.monthPlans)) if (p.categories) delete p.categories[id]
  budget.value.categories = budget.value.categories.filter((x) => x.id !== id)
}

export function renamePlace(id: string, name: string) {
  const p = placeById(id)
  if (p && !p.other) p.name = name.trim()
}
export function setPlaceGroups(id: string, groups: Group[]) {
  const p = placeById(id)
  if (p && !p.other) p.groups = GROUPS.filter((g) => groups.includes(g))
}
export function addPlaceIn(name: string, groups: Group[]): Place {
  const p: Place = { id: uid(), name: name.trim(), groups: GROUPS.filter((g) => groups.includes(g)) }
  budget.value.places.push(p)
  return p
}
/** Adds one category's plan to another's, month by month (target is a general category). */
function addPlanTo(from: Category, to: Category) {
  const months = new Set<string>(from.month ? [from.month] : [])
  for (const [m, p] of Object.entries(budget.value.monthPlans))
    if (p.categories && (from.id in p.categories || to.id in p.categories)) months.add(m)
  const before = [...months].map((m) => ({ m, want: (categoryPlan(m, to).value ?? 0) + (categoryPlan(m, from).value ?? 0) }))
  if (!from.month && (from.plan ?? 0) > 0) to.plan = (to.plan ?? 0) + from.plan!
  for (const { m, want } of before)
    if (want !== (categoryPlan(m, to).value ?? 0)) setMonthPlan(m, { categoryId: to.id }, want || null)
}

/** Deletes a place; its items move to another place ("Other" by default). Can be undone. */
export function deletePlace(id: string, moveTo?: string) {
  const p = placeById(id)
  if (!p || p.other) return
  remember()
  moveUses('placeId', id, moveTo ?? otherPlace().id)
  budget.value.places = budget.value.places.filter((x) => x.id !== id)
}

export function updateGoal(id: string, fields: Partial<Omit<Goal, 'id'>>) {
  const g = goalById(id)
  if (!g) return
  for (const [k, v] of Object.entries(fields) as [keyof Goal, string | number | undefined][]) {
    if (v === undefined || v === '') delete g[k]
    else (g as unknown as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() : v
  }
}
/** Deletes a goal; its items move to another goal, or keep no goal (undefined). Can be undone. */
export function deleteGoal(id: string, moveTo?: string) {
  remember()
  moveUses('goalId', id, moveTo)
  budget.value.goals = budget.value.goals.filter((x) => x.id !== id)
}
/** A goal's progress over all months, done items only: saved = Savings deposits − withdrawals with this goal;
 * spent = money that went out with it (Expenses, Bills, Debt). */
export function goalProgress(id: string) {
  let saved = 0
  let spent = 0
  for (const i of budget.value.items) {
    if (i.goalId !== id || !isDone(i)) continue
    if (i.group === 'savings') saved += i.direction === 'withdrawal' ? -i.amount : i.amount
    else if (!isInflow(i)) spent += i.amount
  }
  return { saved, spent }
}

// ---------- backup ----------
export interface Backup {
  app: 'home-budget-planner'
  version: 2
  saved: string // ISO date and time
  budget: Budget
}
export function makeBackup(): Backup {
  const b = clone(budget.value)
  delete b.anchorMonth
  return { app: 'home-budget-planner', version: 2, saved: new Date().toISOString(), budget: b }
}
/** Reads a backup file's text; null when it isn't a backup of this app (old backups aren't supported). */
export function readBackup(text: string): Backup | null {
  try {
    const x = JSON.parse(text) as Partial<Backup>
    const b = x?.budget
    if (x?.app !== 'home-budget-planner' || x.version !== 2 || !b || b.version !== 2) return null
    if (![b.categories, b.places, b.goals, b.items, b.rules].every(Array.isArray) || !b.plans || !b.monthPlans) return null
    return x as Backup
  } catch {
    return null
  }
}
/** Replaces your own budget with a backup's (never the demo's). On the server all budget rows are replaced. The backup
 * gets new ids (so it can be restored into any account), and its built-in "Other" category and place become this
 * account's own (the database keeps those). */
export function restoreBackup(backup: Backup) {
  const b = withOthers(clone(backup.budget))
  const ids = new Map<string, string>()
  const own = mine.value
  for (const c of b.categories) ids.set(c.id, (c.other && own.categories.find((x) => x.other && x.group === c.group)?.id) || uid())
  for (const p of b.places) ids.set(p.id, (p.other && own.places.find((x) => x.other)?.id) || uid())
  for (const x of [...b.goals, ...b.rules, ...b.items]) ids.set(x.id, uid())
  const id = (old?: string) => (old === undefined ? undefined : (ids.get(old) ?? old))
  const fields = (f: ItemFields) => {
    f.categoryId = id(f.categoryId)!
    f.placeId = id(f.placeId)!
    if (f.goalId) f.goalId = id(f.goalId)
  }
  b.categories.forEach((c) => (c.id = id(c.id)!))
  b.places.forEach((p) => {
    p.id = id(p.id)!
    p.groups = GROUPS.filter((g) => p.groups.includes(g)) // in the app's order, as the server gives them back
  })
  b.goals.forEach((g) => (g.id = id(g.id)!))
  b.rules.forEach((r) => {
    r.id = id(r.id)!
    fields(r.template)
  })
  b.items.forEach((i) => {
    i.id = id(i.id)!
    fields(i)
    if (i.ruleId) {
      i.ruleId = id(i.ruleId)
      i.ruleDate ??= i.date
    }
  })
  for (const p of Object.values(b.monthPlans))
    if (p.categories) p.categories = Object.fromEntries(Object.entries(p.categories).map(([c, v]) => [id(c)!, v]))
  demo.value = null
  undoCopy = null
  replaceNext = true
  mine.value = b
}
