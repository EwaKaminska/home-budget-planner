// t('month.balanceNow') returns the text for the current language; t('month.leftOf', { left, plan }) fills in {left}
// and {plan}. Counted words: '{n} {n:pozycja|pozycje|pozycji}' picks the form for the number n (Polish: one, few,
// many; English: one, other), so a text says "1 item", "2 items", "5 pozycji".
// Step 12 part 3 (owner, 13 Dec 2026): English and Polish. Logged out: the language chosen in this browser
// (the PL / EN switch on the login screens), else the device's (Polish when the browser is set to Polish). Logged in:
// the account's language (Settings › Preferences); it also becomes this browser's choice, so the login screens keep it.
import { ref } from 'vue'
import { en } from './en'
import { pl } from './pl'

const messages = { en, pl }
export type Language = keyof typeof messages
export const LANGUAGES: Language[] = ['pl', 'en']
const KEY = 'hbp-v2-lang'
const deviceLanguage = (): Language => (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase().startsWith('pl') ? 'pl' : 'en'
const saved = localStorage.getItem(KEY)
const language = ref<Language>(saved === 'pl' || saved === 'en' ? saved : deviceLanguage())
document.documentElement.lang = language.value

export const currentLanguage = () => language.value
/** Changes the language shown now and remembers it in this browser (login screens). */
export function setLanguage(l: Language) {
  language.value = l
  localStorage.setItem(KEY, l)
  document.documentElement.lang = l
}

// Locale for dates and month names (day before month, like most of Europe).
export const dateLocale = () => (language.value === 'en' ? 'en-GB' : 'pl-PL')

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]
export type MessageKey = Leaves<typeof en>

const plural = (l: Language, n: number, forms: string[]) => {
  const rule = new Intl.PluralRules(l === 'pl' ? 'pl-PL' : 'en-GB').select(n)
  if (l === 'en') return rule === 'one' ? forms[0]! : (forms[1] ?? forms[0]!)
  return rule === 'one' ? forms[0]! : rule === 'few' ? (forms[1] ?? forms[0]!) : (forms[2] ?? forms[1] ?? forms[0]!)
}

export function t(key: MessageKey | string, params: Record<string, string | number> = {}): string {
  const l = language.value
  let node: unknown = messages[l]
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part]
  if (typeof node !== 'string') {
    if (import.meta.env.DEV) console.warn('Missing text:', key)
    return key
  }
  return node
    .replace(/\{(\w+):([^}]+)\}/g, (_, name: string, forms: string) => plural(l, Number(params[name] ?? 0), forms.split('|')))
    .replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`))
}
