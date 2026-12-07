// Field checks of the login screens (the password rules are the same as passwordOk in budget/profile.ts). They return the message to show, or '' when the value is fine.
import { t } from '@/i18n'
import { emailOk } from '@/budget/profile'

export const PASSWORD_RULES = [
  { key: 'length', test: (v: string) => v.length >= 8 },
  { key: 'letter', test: (v: string) => /\p{L}/u.test(v) },
  { key: 'number', test: (v: string) => /\d/.test(v) },
  { key: 'special', test: (v: string) => /[^\p{L}\d]/u.test(v) },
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
