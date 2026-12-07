// Repeating items: which dates a rule falls on in a month, and a short description of the rule.
import { t } from '@/i18n'
import type { Repeat, Rule } from './types'
import { dateLong, dayIn, daysInMonth, monthOf, monthsBetween, parseDate, weekdayShort } from './dates'

const DAY = 86_400_000
const dayNumber = (date: string) => Math.round(parseDate(date).getTime() / DAY)

/** Dates of the rule inside a month, from its start (inclusive) to its end (inclusive). */
export function occurrences(rule: Pick<Rule, 'start' | 'until' | 'repeat'>, month: string): string[] {
  const { start, until, repeat } = rule
  if (month < monthOf(start)) return []
  if (until && month > monthOf(until)) return []
  const out: string[] = []
  const interval = Math.max(1, repeat.interval || 1)
  if (repeat.kind === 'monthly') {
    if (monthsBetween(monthOf(start), month) % interval === 0) out.push(dayIn(month, parseDate(start).getDate()))
  } else {
    const startNo = dayNumber(start)
    const startWeek = Math.floor((startNo + 4) / 7) // weeks counted from a Sunday
    for (let d = 1; d <= daysInMonth(month); d++) {
      const date = dayIn(month, d)
      const no = dayNumber(date)
      if (no < startNo) continue
      if (repeat.kind === 'days') {
        if ((no - startNo) % interval === 0) out.push(date)
      } else {
        const wd = parseDate(date).getDay()
        const days = repeat.weekdays.length ? repeat.weekdays : [parseDate(start).getDay()]
        if (days.includes(wd) && (Math.floor((no + 4) / 7) - startWeek) % interval === 0) out.push(date)
      }
    }
  }
  return out.filter((d) => d >= start && (!until || d <= until))
}

export function describeRepeat(repeat: Repeat, start: string, until?: string): string {
  const n = Math.max(1, repeat.interval || 1)
  let text: string
  if (repeat.kind === 'monthly') {
    text = t(n === 1 ? 'repeat.summary.monthly' : 'repeat.summary.monthlyN', { n, day: parseDate(start).getDate() })
  } else if (repeat.kind === 'days') {
    text = t('repeat.summary.days', { n })
  } else {
    const days = (repeat.weekdays.length ? repeat.weekdays : [parseDate(start).getDay()])
      .slice()
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)) // Monday first
      .map(weekdayShort)
      .join(', ')
    text = t(n === 1 ? 'repeat.summary.weekly' : 'repeat.summary.weeklyN', { n, days })
  }
  return until ? text + t('repeat.summary.until', { date: dateLong(until) }) : text
}
