// t('month.balanceNow') returns the text for the current language; t('month.leftOf', { left, plan }) fills in {left} and {plan}.
// Only English for now; Polish is added in step 12 as pl.ts.
import { en } from './en'

const messages = { en }
export type Language = keyof typeof messages
let language: Language = 'en'

// Locale for dates and month names (day before month, like most of Europe).
export const dateLocale = () => (language === 'en' ? 'en-GB' : 'pl-PL')

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]
export type MessageKey = Leaves<typeof en>

export function t(key: MessageKey | string, params: Record<string, string | number> = {}): string {
  let node: unknown = messages[language]
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part]
  if (typeof node !== 'string') {
    if (import.meta.env.DEV) console.warn('Missing text:', key)
    return key
  }
  return node.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}
