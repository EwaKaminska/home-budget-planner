// The Year view's numbers (step 6a part 3). Same words, same numbers as the Month page:
// a month's group Total = paid + to pay, Savings = deposits, end of month = Forecast end of month.
// On top of that, the gray forecast (PLAN.md → Recurrence): repeating items not created yet in the current and future
// months, calculated from the rules and never saved. They count as "to pay" / "expected" (not done).
import { budget, isDone, itemsIn, totals } from './store'
import type { Group, ItemFields } from './types'
import { GROUPS, isInflow } from './types'
import { addMonths, thisMonth } from './dates'
import { occurrences } from './recurrence'

export interface Parts { done: number; open: number; forecast: number } // forecast = from rules, not created yet
export interface MonthRow {
  month: string
  groups: Record<Group, Parts> // Savings: deposits
  withdrawals: Parts
  end: number // end of month, incl. the forecast
  endForecast: number // the forecast's share in `end` (carried over from earlier months too)
  hasItems: boolean
}
export interface YearStats {
  year: number
  months: MonthRow[]
  groups: Record<Group, Parts>
  withdrawals: Parts
  start: number // money at the start of the year (incl. the forecast of earlier months, for a future year)
  end: number // expected at the end of the year
  hasData: boolean
}

const noParts = (): Parts => ({ done: 0, open: 0, forecast: 0 })
export const partsTotal = (p: Parts) => p.done + p.open + p.forecast

/** Repeating items a month would get that aren't created yet (current and future months only). */
export function forecastItems(month: string): ItemFields[] {
  if (month < thisMonth()) return []
  const out: ItemFields[] = []
  for (const rule of budget.value.rules) {
    for (const date of occurrences(rule, month)) if (!rule.done.includes(date)) out.push(rule.template)
  }
  return out
}

const add = (row: { groups: Record<Group, Parts>; withdrawals: Parts }, i: ItemFields, key: keyof Parts) => {
  const p = i.group === 'savings' && i.direction === 'withdrawal' ? row.withdrawals : row.groups[i.group]
  p[key] += i.amount
}
const signed = (i: ItemFields) => (isInflow(i) ? i.amount : -i.amount)

export function yearStats(year: number): YearStats {
  void budget.value // recompute on any change
  const first = `${year}-01`
  const now = thisMonth()
  const openings = budget.value.openings ?? {}
  // The forecast carries over from month to month, like the balance: start where the forecast starts (this month).
  let carried = 0
  for (let m = now; m < first; m = addMonths(m, 1)) {
    if (openings[m] !== undefined) carried = 0
    carried += forecastItems(m).reduce((s, i) => s + signed(i), 0)
  }
  const startForecast = openings[first] !== undefined ? 0 : carried
  const months: MonthRow[] = []
  for (let k = 0; k < 12; k++) {
    const month = addMonths(first, k)
    const row: MonthRow = {
      month,
      groups: Object.fromEntries(GROUPS.map((g) => [g, noParts()])) as Record<Group, Parts>,
      withdrawals: noParts(),
      end: 0,
      endForecast: 0,
      hasItems: false,
    }
    const items = itemsIn(month)
    for (const i of items) add(row, i, isDone(i) ? 'done' : 'open')
    const fc = forecastItems(month)
    for (const i of fc) add(row, i, 'forecast')
    if (openings[month] !== undefined) carried = 0 // a corrected start replaces what was carried over
    carried += fc.reduce((s, i) => s + signed(i), 0)
    row.end = totals(month).forecast + carried
    row.endForecast = carried
    row.hasItems = items.length > 0
    months.push(row)
  }
  const sum = (pick: (r: MonthRow) => Parts): Parts =>
    months.reduce((s, r) => {
      const p = pick(r)
      return { done: s.done + p.done, open: s.open + p.open, forecast: s.forecast + p.forecast }
    }, noParts())
  return {
    year,
    months,
    groups: Object.fromEntries(GROUPS.map((g) => [g, sum((r) => r.groups[g])])) as Record<Group, Parts>,
    withdrawals: sum((r) => r.withdrawals),
    start: totals(first).opening + startForecast,
    end: months[11]!.end,
    hasData: months.some((r) => r.hasItems || GROUPS.some((g) => r.groups[g].forecast > 0) || r.withdrawals.forecast > 0),
  }
}
