// The Year view's numbers (step 6a part 3). Same words, same numbers as the Month page:
// a month's group Total = paid + to pay, Savings = deposits, end of month = Forecast end of month.
// On top of that, the gray forecast, never saved, counted as still to come (not done):
// - repeating: repeating items not created yet, in the current and future months (PLAN.md → Recurrence);
// - plan (owner's idea 1, 7 Dec 2026): in months after the current one, a group with a plan is expected to reach it.
//   Items (entered + repeating) are part of the plan, not added to it: plan part = plan − items, never below 0.
//   The current month is left as on the Month page, so its end of month is the same number there.
import { budget, groupPlan, isDone, itemsIn, totals } from './store'
import type { Group, ItemFields } from './types'
import { GROUPS, has, isInflow } from './types'
import { addMonths, thisMonth } from './dates'
import { occurrences } from './recurrence'

export interface Parts {
  done: number
  open: number // entered, not done yet
  forecast: number // repeating items not created yet
  plan: number // the rest of the plan, after the current month
}
export interface MonthRow {
  month: string
  groups: Record<Group, Parts> // Savings: deposits
  withdrawals: Parts
  everyday: number // withdrawals used for everyday spending (entered items)
  end: number // end of month, incl. the forecast
  endForecast: number // the forecast's share in `end` (carried over from earlier months too)
  hasItems: boolean
}
export interface Insights {
  finished: number // months of this year that are over and have items
  avgSpending?: number // Expenses + Bills + Debt, finished months
  topMonth?: { month: string; spending: number }
  overIncome: string[] // finished months where Expenses + Bills + Debt > Income
  savingsRate?: number // (deposits − withdrawals) / income, finished months, in %
  everydayMonths: string[] // months with a withdrawal for everyday spending
}
export interface YearStats {
  year: number
  months: MonthRow[]
  groups: Record<Group, Parts>
  withdrawals: Parts
  everyday: number
  start: number // money at the start of the year (incl. the forecast of earlier months, for a future year)
  end: number // expected at the end of the year
  hasData: boolean
  insights: Insights
}

const noParts = (): Parts => ({ done: 0, open: 0, forecast: 0, plan: 0 })
export const partsTotal = (p: Parts) => p.done + p.open + p.forecast + p.plan
/** Still to come: entered but not done, plus both kinds of forecast. */
export const partsLater = (p: Parts) => p.open + p.forecast + p.plan
export const SPENDING: Group[] = ['expenses', 'bills', 'debt']

/** Repeating items a month would get that aren't created yet (current and future months only). */
export function forecastItems(month: string): ItemFields[] {
  if (month < thisMonth()) return []
  const out: ItemFields[] = []
  for (const rule of budget.value.rules) {
    for (const date of occurrences(rule, month)) if (!rule.done.includes(date)) out.push(rule.template)
  }
  return out
}

const signed = (i: ItemFields) => (isInflow(i) ? i.amount : -i.amount)

/** One month: items, repeating forecast and plan forecast; `net` = what the forecast adds to the end of the month. */
function monthRow(month: string): { row: MonthRow; net: number } {
  const row: MonthRow = {
    month,
    groups: Object.fromEntries(GROUPS.map((g) => [g, noParts()])) as Record<Group, Parts>,
    withdrawals: noParts(),
    everyday: 0,
    end: 0,
    endForecast: 0,
    hasItems: false,
  }
  const put = (i: ItemFields, key: keyof Parts) => {
    const p = i.group === 'savings' && i.direction === 'withdrawal' ? row.withdrawals : row.groups[i.group]
    p[key] += i.amount
  }
  const items = itemsIn(month)
  for (const i of items) {
    put(i, isDone(i) ? 'done' : 'open')
    if (i.group === 'savings' && i.direction === 'withdrawal' && i.purpose === 'everyday') row.everyday += i.amount
  }
  row.hasItems = items.length > 0
  const fc = forecastItems(month)
  for (const i of fc) put(i, 'forecast')
  let net = fc.reduce((s, i) => s + signed(i), 0)
  if (month > thisMonth()) {
    for (const g of GROUPS) {
      if (!has(g, 'plan')) continue
      const plan = groupPlan(month, g).value ?? 0
      const p = row.groups[g]
      const rest = plan - (p.done + p.open + p.forecast)
      if (rest > 0) {
        p.plan = rest
        net -= rest // every group with a plan is money going out (Savings: deposits)
      }
    }
  }
  return { row, net }
}

export function yearStats(year: number): YearStats {
  void budget.value // recompute on any change
  const first = `${year}-01`
  const now = thisMonth()
  const openings = budget.value.openings ?? {}
  // The forecast carries over from month to month, like the balance: start where the forecast starts (this month).
  let carried = 0
  for (let m = now; m < first; m = addMonths(m, 1)) {
    if (openings[m] !== undefined) carried = 0
    carried += monthRow(m).net
  }
  const startForecast = openings[first] !== undefined ? 0 : carried
  const months: MonthRow[] = []
  for (let k = 0; k < 12; k++) {
    const month = addMonths(first, k)
    const { row, net } = monthRow(month)
    if (openings[month] !== undefined) carried = 0 // a corrected start replaces what was carried over
    carried += net
    row.end = totals(month).forecast + carried
    row.endForecast = carried
    months.push(row)
  }
  const sum = (pick: (r: MonthRow) => Parts): Parts =>
    months.reduce((s, r) => {
      const p = pick(r)
      return { done: s.done + p.done, open: s.open + p.open, forecast: s.forecast + p.forecast, plan: s.plan + p.plan }
    }, noParts())
  return {
    year,
    months,
    groups: Object.fromEntries(GROUPS.map((g) => [g, sum((r) => r.groups[g])])) as Record<Group, Parts>,
    withdrawals: sum((r) => r.withdrawals),
    everyday: months.reduce((s, r) => s + r.everyday, 0),
    start: totals(first).opening + startForecast,
    end: months[11]!.end,
    hasData: months.some((r) => r.hasItems || [...GROUPS.map((g) => r.groups[g]), r.withdrawals].some((p) => p.forecast + p.plan > 0)),
    insights: insightsOf(months, now),
  }
}

/** Insights (owner's idea 3, 7 Dec 2026, from v1): finished months only, a month still running would pull averages down. */
function insightsOf(months: MonthRow[], now: string): Insights {
  const spend = (r: MonthRow) => SPENDING.reduce((s, g) => s + partsTotal(r.groups[g]), 0)
  const done = months.filter((r) => r.month < now && r.hasItems)
  const out: Insights = {
    finished: done.length,
    overIncome: done.filter((r) => spend(r) > partsTotal(r.groups.income)).map((r) => r.month),
    everydayMonths: months.filter((r) => r.everyday > 0).map((r) => r.month),
  }
  if (!done.length) return out
  out.avgSpending = Math.round(done.reduce((s, r) => s + spend(r), 0) / done.length)
  const top = done.reduce((a, b) => (spend(b) > spend(a) ? b : a))
  out.topMonth = { month: top.month, spending: spend(top) }
  const income = done.reduce((s, r) => s + partsTotal(r.groups.income), 0)
  const saved = done.reduce((s, r) => s + partsTotal(r.groups.savings) - partsTotal(r.withdrawals), 0)
  if (income > 0) out.savingsRate = Math.round((saved / income) * 1000) / 10
  return out
}
