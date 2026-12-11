// Field checks of the login screens. They return the message to show, or '' when the value is fine.
// The password rules match Supabase's (owner, 7 Dec 2026): at least 8 characters, a lowercase and an uppercase letter
// (a-z, A-Z), a digit and a symbol from Supabase's list (SYMBOL). Used by the login screens and Settings › Profile.
import { t } from '@/i18n'
import { emailOk, SYMBOL } from '@/budget/profile'

export const PASSWORD_RULES = [
  { key: 'length', test: (v: string) => v.length >= 8 },
  { key: 'lower', test: (v: string) => /[a-z]/.test(v) },
  { key: 'upper', test: (v: string) => /[A-Z]/.test(v) },
  { key: 'number', test: (v: string) => /\d/.test(v) },
  { key: 'symbol', test: (v: string) => SYMBOL.test(v) },
] as const

export const emailProblem = (v: string) => (!v.trim() ? t('auth.needEmail') : emailOk(v) ? '' : t('auth.badEmail'))
export const passwordProblem = (v: string) => (v ? '' : t('auth.needPassword'))
export const nameProblem = (v: string) => (v.trim() ? '' : t('auth.needName'))
export function newPasswordProblem(v: string) {
  if (!v) return t('auth.choosePassword')
  const missing = PASSWORD_RULES.filter((r) => !r.test(v)).map((r) => t(`auth.rules.${r.key}`))
  if (!missing.length) return ''
  const last = missing.pop()!
  const list = (missing.length ? `${missing.join(', ')} ${t('auth.and')} ` : '') + last
  return t('auth.passwordNeeds', { list })
}
