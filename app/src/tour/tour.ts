// The tour (step 6b, owner 7 Dec 2026): 14 cards on demo data, each pointing at one part of the Month page.
// It starts by itself once per account, only in the tab where the person logged in; "Take the tour again" in the
// account menu. Skip / Esc puts back what was open before; "Start my budget" opens your own data, "Explore demo data"
// stays in the demo. Card and phone sheet: TourLayer.vue.
import { ref } from 'vue'
import { closeDemo, demoMode, openDemo, prefs } from '@/budget/store'
import type { SectionView } from '@/budget/store'
import { updateAccount } from '@/budget/account'

export interface TourStep {
  key: string // texts: tour.steps.<key>
  /** What to point at: a selector, or a function for elements that need a choice; none = card in the middle. */
  target?: string | (() => Element | null)
  /** The expenses section shows this view during the step (the plan step needs Categories). */
  expensesView?: SectionView
}

/** The first element of a selector that is on screen (the add button exists twice: computers and phones). */
export const visible = (selector: string): Element | null =>
  [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length > 0) ?? null

/** A row in a spending section, bills first (rent, internet), so the text about paying matches what is shown. */
const spendingRow = (inside: string) => () => {
  for (const g of ['bills', 'expenses', 'debt']) {
    const el = visible(`[data-tour=section-${g}] ${inside}`)
    if (el) return el
  }
  return visible(inside)
}

export const STEPS: TourStep[] = [
  { key: 'welcome' },
  { key: 'monthNav', target: '[data-tour=month-nav]' },
  { key: 'balance', target: '[data-tour=tile-balance]' },
  { key: 'tile', target: '[data-tour=tile-expenses]' },
  { key: 'viewSwitch', target: '[data-tour=section-expenses] [data-tour=view-switch]', expensesView: 'items' },
  { key: 'plan', target: '[data-tour=section-expenses] [data-tour=plan]', expensesView: 'categories' },
  { key: 'add', target: '[data-tour=add]' },
  { key: 'repeat', target: spendingRow('[data-tour=row][data-repeat=yes]'), expensesView: 'items' },
  { key: 'status', target: spendingRow('[data-tour=row][data-open=yes] [data-tour=status]'), expensesView: 'items' },
  { key: 'stillToPay', target: '[data-tour=still-to-pay]' },
  { key: 'chart', target: '[data-tour=chart]' },
  { key: 'year', target: '[data-tour=nav-year]' },
  { key: 'avatar', target: '[data-tour=avatar]' },
  { key: 'end' },
]

export const tourOpen = ref(false)
export type TourEnd = 'skip' | 'own' | 'demo'

/** Set by AppShell: opens the Month page on the current month (the tour always runs there). */
let showMonth: () => void = () => {}
export const setTourHost = (fn: () => void) => (showMonth = fn)
/** Called after the tour closes (part 3: the start window on the first run). */
let afterTour: (end: TourEnd, firstRun: boolean) => void = () => {}
export const setAfterTour = (fn: typeof afterTour) => (afterTour = fn)

let before: { demo: boolean; expensesView?: SectionView } | null = null
let firstRun = false

export function startTour(first = false) {
  if (tourOpen.value) return
  firstRun = first
  updateAccount({ tourSeen: true })
  before = { demo: demoMode.value, expensesView: prefs.sectionView.expenses }
  openDemo()
  showMonth()
  tourOpen.value = true
}

/** Shows the expenses section as a step needs it (stored in prefs like the person's own click, put back at the end). */
export function setExpensesView(v?: SectionView) {
  if (v) prefs.sectionView = { ...prefs.sectionView, expenses: v }
}

export function endTour(end: TourEnd) {
  if (!tourOpen.value) return
  tourOpen.value = false
  const b = before
  before = null
  prefs.sectionView = { ...prefs.sectionView, expenses: b?.expensesView ?? 'items' }
  if (b?.expensesView === undefined) {
    const { expenses: _, ...rest } = prefs.sectionView
    prefs.sectionView = rest
  }
  if (end === 'demo') openDemo()
  else if (end === 'own' || !b?.demo) closeDemo()
  showMonth()
  afterTour(end, firstRun)
}
