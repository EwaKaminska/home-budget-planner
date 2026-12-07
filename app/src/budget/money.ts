// Amounts: formatting by currency, and reading what people type (numbers or simple sums like "53*2").

export type Currency = 'PLN' | 'EUR' | 'USD'

// The format follows the currency, not the language (owner's decision):
// PLN "1 234,56 zł", EUR "1 234,56 €", USD "$1,234.56".
const LOCALE: Record<Currency, string> = { PLN: 'pl-PL', EUR: 'pl-PL', USD: 'en-US' }
const cache = new Map<string, Intl.NumberFormat>()
function formatter(currency: Currency, decimals: boolean) {
  const key = currency + decimals
  if (!cache.has(key)) {
    cache.set(
      key,
      new Intl.NumberFormat(LOCALE[currency], {
        style: 'currency',
        currency,
        // Polish leaves 4-digit numbers ungrouped ("1234 zł"); 'always' gives "1 234 zł".
        useGrouping: 'always',
        minimumFractionDigits: decimals ? 2 : 0,
        maximumFractionDigits: decimals ? 2 : 0,
      } as unknown as Intl.NumberFormatOptions),
    )
  }
  return cache.get(key)!
}

/**
 * 123456 → "1 234,56 zł". short: no decimals when they are ,00 (for tiles and charts).
 * symbol: false → "1 234,56" (item rows: the currency shows once, in the section total; owner, 6 Dec 2026).
 */
export function formatMoney(cents: number, currency: Currency, opts: { short?: boolean; sign?: boolean; symbol?: boolean } = {}) {
  const whole = cents % 100 === 0
  const f = formatter(currency, !(opts.short && whole))
  const value = Math.abs(cents) / 100
  const text =
    opts.symbol === false
      ? f.formatToParts(value).filter((p) => p.type !== 'currency').map((p) => p.value).join('').trim()
      : f.format(value)
  if (cents < 0) return '−' + text
  if (opts.sign && cents > 0) return '+' + text
  return text
}

/** Plain number for an input field: 123456 → "1234,56" (PLN/EUR) or "1234.56" (USD). */
export function plainAmount(cents: number, currency: Currency) {
  const s = (cents / 100).toFixed(2).replace(/\.00$/, '')
  return currency === 'USD' ? s : s.replace('.', ',')
}

/**
 * Reads "120+35,50", "53*2", "(10+5)/3", "1 234,56". Comma or dot as decimal.
 * Returns cents, or null when it can't be read. Only + − * / ( ) and numbers are allowed.
 */
export function parseAmount(input: string): number | null {
  const src = input.replace(/[\s ]/g, '').replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.')
  if (!src) return null
  let i = 0
  const peek = () => src[i]
  function number(): number | null {
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i))
    if (!m) return null
    i += m[0].length
    return parseFloat(m[0])
  }
  function factor(): number | null {
    if (peek() === '-') { i++; const v = factor(); return v === null ? null : -v }
    if (peek() === '+') { i++; return factor() }
    if (peek() === '(') {
      i++
      const v = expr()
      if (v === null || peek() !== ')') return null
      i++
      return v
    }
    return number()
  }
  function term(): number | null {
    let v = factor()
    while (v !== null && (peek() === '*' || peek() === '/')) {
      const op = src[i++]
      const r = factor()
      if (r === null) return null
      if (op === '/' && r === 0) return null
      v = op === '*' ? v * r : v / r
    }
    return v
  }
  function expr(): number | null {
    let v = term()
    while (v !== null && (peek() === '+' || peek() === '-')) {
      const op = src[i++]
      const r = term()
      if (r === null) return null
      v = op === '+' ? v + r : v - r
    }
    return v
  }
  const value = expr()
  if (value === null || i !== src.length || !isFinite(value)) return null
  return Math.round(value * 100)
}

// ---------- typing in an amount field (owner, 7 Dec 2026) ----------
/** Everything an amount field drops: letters, currency signs, spaces (they are put back by grouping). */
const NOT_AMOUNT = /[^0-9.,+\-−–*/×÷()]/g
/** What the field shows while typing: only digits, , . + − * / ( ), and a space every three digits of each number's whole
 * part, also inside sums: "abc4000+1250,5" → "4 000+1 250,5". The same space for every currency (a comma would clash
 * with the decimal comma); parseAmount ignores spaces. */
export function typedAmount(raw: string) {
  return raw.replace(NOT_AMOUNT, '').replace(/\d+/g, (run, at: number, all: string) =>
    all[at - 1] === ',' || all[at - 1] === '.' ? run : run.replace(/\B(?=(\d{3})+(?!\d))/g, ' '),
  )
}
/** How many characters that stay (not dropped, not spaces) come before a position: keeps the cursor in its place. */
export const keptBefore = (raw: string, pos: number) => raw.slice(0, pos).replace(NOT_AMOUNT, '').length

/** True when the text is a sum (has an operator), so it is worth keeping as a formula. */
export const isFormula = (input: string) => /\d\s*[-+*/×÷−]\s*[\d(.]|[()]/.test(input.trim().replace(/^[-−]/, ''))

/** "zł", "€" or "$": for captions like "Amounts in zł" where the amounts themselves show no symbol. */
export const currencySymbol = (currency: Currency) =>
  formatter(currency, false).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
