// Small date helpers. Dates are 'YYYY-MM-DD', months 'YYYY-MM', always in local time.
import { dateLocale } from '@/i18n'

const pad = (n: number) => String(n).padStart(2, '0')
export const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y!, m! - 1, d ?? 1)
}
export const today = () => toDate(new Date())
export const monthOf = (date: string) => date.slice(0, 7)
export const thisMonth = () => monthOf(today())
export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(y!, m!, 0).getDate()
}
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y!, m! - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
export const monthsBetween = (a: string, b: string) => {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb! - ya!) * 12 + (mb! - ma!)
}
/** Same day in another month, cut to the month's last day (31 → 30). */
export const dayIn = (month: string, day: number) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`
export const addDays = (date: string, n: number) => {
  const d = parseDate(date)
  d.setDate(d.getDate() + n)
  return toDate(d)
}

// Polish month names come in lower case ("grudzień"); in titles and lists they start with a capital
const capital = (s: string) => s.charAt(0).toLocaleUpperCase(dateLocale()) + s.slice(1)
export const monthLong = (month: string) =>
  capital(parseDate(month + '-01').toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' }))
export const monthName = (m: number) => capital(new Date(2000, m - 1, 1).toLocaleDateString(dateLocale(), { month: 'long' }))
/** 03.12.2026: numbers only, day first (owner, 6 Dec 2026). */
export const dateNumeric = (date: string) => date.split('-').reverse().join('.')
export const dateShort = (date: string) => parseDate(date).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })
export const dateLong = (date: string) =>
  parseDate(date).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' })
export const weekdayShort = (wd: number) =>
  new Date(2024, 0, 7 + wd).toLocaleDateString(dateLocale(), { weekday: 'short' }) // 7 Jan 2024 was a Sunday
