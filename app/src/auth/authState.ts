// Which login screen is open (from the address: /login, /register…) and what the screens share
// (the typed email and name, a notice shown once on Log in).
import { reactive, ref } from 'vue'
import { t } from '@/i18n'

export const AUTH_VIEWS = ['login', 'register', 'check-email', 'forgot', 'forgot-sent', 'reset'] as const
export type AuthView = (typeof AUTH_VIEWS)[number]
export const authViewOf = (path: string): AuthView | null =>
  (AUTH_VIEWS as readonly string[]).includes(path.slice(1)) ? (path.slice(1) as AuthView) : null

export const authView = ref<AuthView>(authViewOf(location.pathname) ?? 'login')
export const auth = reactive({ email: '', name: '', notice: '' })

export function goAuth(view: AuthView, replace = false) {
  authView.value = view
  history[replace ? 'replaceState' : 'pushState'](null, '', `/${view}`)
  window.scrollTo(0, 0)
}
window.addEventListener('popstate', () => {
  const v = authViewOf(location.pathname)
  if (v) authView.value = v
})

// Test addresses that show the error messages (listed in the prototype note on Log in).
export const TEST = { wrong: 'wrong@example.com', unconfirmed: 'unconfirmed@example.com', offline: 'offline@example.com' }
export const isTest = (email: string, which: keyof typeof TEST) => email.trim().toLowerCase() === TEST[which]

/** The page title follows the screen, as in the prototype. */
export const setTitle = (title: string) => (document.title = `${title} | ${t('app.name')}`)
