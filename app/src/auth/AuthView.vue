<script setup lang="ts">
// The login screens (step 6b; layout as html-prototype/, owner 7 Dec 2026): two columns from 1024 px, the brand side on the
// left (app name, line, a sample Balance tile from the new model), the form on the right; phones: the form only with the
// app name on top. Light/dark button top right. Screens: Log in, Create account, Check your email, Reset your password,
// Check your email (reset), Set a new password; and the restore screen of an account in the trash. Connected to Supabase in
// step 9 (budget/account.ts). Step 10: "Continue with Google" and the line "or use your email" on top of Log in and Create
// account, as in the prototype; when the way back from Google brought no login, Log in says so.
import { computed, nextTick, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { ArrowRightToLineIcon, CircleCheckIcon, MoonIcon, SunIcon, TriangleAlertIcon, WalletIcon } from '@/components/icons'
import { currentLanguage, setLanguage, t } from '@/i18n'
import { isDark, toggleTheme } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { dateLong } from '@/budget/dates'
import {
  deletedAt, googleFailed, linkExpired, logIn, logOut, phase, register, resendConfirmation, restoreAccount, sendReset, sessionEmail, setNewPassword,
} from '@/budget/account'
import AuthField from './AuthField.vue'
import AuthForm from './AuthForm.vue'
import ResendButton from './ResendButton.vue'
import GoogleButton from './GoogleButton.vue'
import { auth, authView, goAuth, setTitle } from './authState'
import { emailProblem, nameProblem, newPasswordProblem, passwordProblem } from './checks'

type Field = InstanceType<typeof AuthField>
const otherLanguage = computed(() => (currentLanguage() === 'pl' ? 'en' : 'pl'))
const nameField = ref<Field>()
const emailField = ref<Field>()
const passwordField = ref<Field>()
const password = ref('')

const notice = ref('')
const heading = ref<HTMLElement>()
const restoring = computed(() => phase.value === 'deleted')
const title = computed(() => {
  if (restoring.value) return t('auth.restore.title')
  const v = authView.value
  return t(`auth.${v === 'check-email' ? 'checkEmail' : v === 'forgot-sent' ? 'forgotSent' : v}.title`)
})
// Every screen change: title in the tab, the notice (shown once), focus on the heading for screen readers.
watch(
  [authView, restoring],
  async (v) => {
    setTitle(title.value)
    password.value = ''
    notice.value = v[0] === 'login' ? auth.notice : ''
    auth.notice = ''
    await nextTick()
    heading.value?.focus({ preventScroll: true })
  },
  { immediate: true },
)

const submitLogin = () => logIn(auth.email, password.value, () => goAuth('check-email'))
async function submitRegister() {
  const problem = await register(auth.name, auth.email, password.value)
  if (problem) return problem
  goAuth('check-email')
}
async function submitForgot() {
  const problem = await sendReset(auth.email)
  if (problem) return problem
  goAuth('forgot-sent')
}
const submitReset = () => setNewPassword(password.value)
const deleteDate = computed(() => {
  if (!deletedAt.value) return ''
  const d = new Date(new Date(deletedAt.value).getTime() + 30 * 86400000)
  return dateLong(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
})
/** The line "or use your email" between the Google button and the form (prototype: a rule on both sides). */
const orLine =
  "text-muted-foreground my-5 flex items-center gap-3 text-sm before:flex-1 before:border-t before:content-[''] after:flex-1 after:border-t after:content-['']"
function toForgot() {
  goAuth('forgot')
}
function toRegister() {
  goAuth('register')
}

// A made-up month for the brand side (amounts in grosz): one sum anyone can check,
// income − the four groups = what's left (9 000 − 7 170 = 1 830; owner, 16 Dec 2026).
const money = (cents: number) => formatMoney(cents, 'PLN', { short: true })
const sampleGroups = [
  { key: 'expenses', amount: 312000, bg: 'bg-expenses' },
  { key: 'bills', amount: 215000, bg: 'bg-bills' },
  { key: 'debt', amount: 90000, bg: 'bg-debt' },
  { key: 'savings', amount: 100000, bg: 'bg-savings' },
]
const sample = {
  income: 900000,
  groups: sampleGroups,
  left: 900000 - sampleGroups.reduce((sum, g) => sum + g.amount, 0),
}
// the privacy policy: a static page (public/privacy.html), opened in the app's language
const privacyUrl = computed(() => `/privacy.html?lang=${currentLanguage()}`)
const privacyLine = 'text-disclaimer text-center text-[10px] leading-snug'
const privacyLink = 'underline underline-offset-2 hover:text-foreground focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3'
// Forgot password?: smaller and lighter than the other links (owner, 14 Dec 2026)
const forgotLink = 'text-primary text-xs underline underline-offset-4 hover:decoration-2 focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3'
const link = 'text-primary font-medium underline underline-offset-4 hover:decoration-2 focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3'
</script>

<template>
  <div class="relative grid min-h-dvh lg:grid-cols-2">
    <!-- brand side (computers): role brand-side (plum-100 light, plum-950 dark), content centered in the column so it never sits on the edge -->
    <aside class="bg-brand-side text-brand-side-foreground hidden px-12 py-10 lg:flex xl:px-24" aria-hidden="true">
      <div class="mx-auto flex w-full max-w-lg flex-col justify-between gap-10">
        <p class="font-semibold">{{ t('app.name') }}</p>
        <div>
          <p class="text-4xl leading-tight font-semibold tracking-tight text-balance xl:text-[44px]">{{ t('auth.brandLine') }}</p>
          <p class="text-brand-side-muted mt-4 max-w-[44ch] text-base">{{ t('auth.brandLead') }}</p>

          <!-- sample month: income, where the money goes (group colors), what's left at the end of the month -->
          <div class="bg-card text-card-foreground mt-8 rounded-xl border p-5 shadow-lg shadow-black/5">
            <div class="flex items-center justify-between gap-4">
              <p class="flex items-center gap-1.5">
                <WalletIcon class="text-quiet-icon size-4" />
                <span class="text-xs font-semibold">{{ t('auth.sample.income') }}</span>
              </p>
              <p class="text-xl font-semibold tabular-nums">{{ money(sample.income) }}</p>
            </div>
            <p class="text-muted-foreground mt-5 text-xs font-medium">{{ t('auth.sample.where') }}</p>
            <div class="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full">
              <span v-for="g in sample.groups" :key="g.key" :class="g.bg" :style="{ flex: `${g.amount} 1 0` }" />
            </div>
            <ul class="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              <li v-for="g in sample.groups" :key="g.key" class="flex items-center gap-1.5">
                <span class="size-2 rounded-full" :class="g.bg" />
                <span class="text-muted-foreground">{{ t(`groups.${g.key}`) }}</span>
                <b class="ml-auto font-semibold tabular-nums">{{ money(g.amount) }}</b>
              </li>
            </ul>
            <div class="mt-5 flex items-end justify-between gap-4 border-t pt-4">
              <p class="flex items-center gap-1.5">
                <ArrowRightToLineIcon class="text-quiet-icon size-3.5" />
                <span class="text-xs font-semibold">{{ t('auth.sample.left') }}</span>
              </p>
              <p class="text-figure text-[38px] leading-none font-bold tabular-nums">{{ money(sample.left) }}</p>
            </div>
          </div>
        </div>
        <span />
      </div>
    </aside>

    <!-- top right: the language switch (step 12, owner 13 Dec 2026: shows the other language, PL / EN) and light/dark -->
    <div class="absolute top-3 right-3 flex items-center gap-1">
      <Button variant="ghost" size="sm" class="font-semibold" :lang="otherLanguage" data-language-switch @click="setLanguage(otherLanguage)">
        <span aria-hidden="true">{{ otherLanguage.toUpperCase() }}</span>
        <span class="sr-only">{{ t(`language.switchTo.${otherLanguage}`) }}</span>
      </Button>
      <Button variant="ghost" size="icon" @click="toggleTheme">
        <SunIcon v-if="isDark" />
        <MoonIcon v-else />
        <span class="sr-only">{{ isDark ? t('header.themeToLight') : t('header.themeToDark') }}</span>
      </Button>
    </div>

    <main class="flex flex-col items-center px-6 pt-16 pb-10 sm:justify-center sm:pt-10">
      <div class="w-full max-w-[400px]">
        <p class="mb-8 font-semibold lg:hidden">{{ t('app.name') }}</p>
        <h1 ref="heading" tabindex="-1" class="text-[32px] leading-tight font-semibold tracking-tight outline-none">{{ title }}</h1>

        <!-- Your account is deleted (logged in to an account in the 30-day trash): restore or log out; the app stays closed -->
        <template v-if="restoring">
          <p class="text-muted-foreground mt-1">{{ t('auth.restore.sub', { date: deleteDate }) }}</p>
          <p v-if="sessionEmail" class="mt-1 text-sm font-medium">{{ sessionEmail }}</p>
          <div class="mt-6 grid gap-3">
            <AuthForm :fields="[]" :button="t('auth.restore.button')" :busy-label="t('auth.restore.busy')" :submit="restoreAccount" />
            <Button type="button" variant="ghost" size="lg" class="h-11 w-full" @click="logOut">{{ t('auth.restore.logOut') }}</Button>
          </div>
        </template>

        <!-- Log in -->
        <template v-else-if="authView === 'login'">
          <p class="text-muted-foreground mt-1">{{ t('auth.login.sub') }}</p>
          <p v-if="notice" role="status" class="bg-card mt-4 flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm">
            <CircleCheckIcon class="text-done size-4 shrink-0" aria-hidden="true" />{{ notice }}
          </p>
          <p v-if="linkExpired" role="status" class="bg-card mt-4 flex gap-2 rounded-md border px-3 py-2.5 text-sm">
            <TriangleAlertIcon class="text-warning mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ t('auth.linkExpired') }}
          </p>
          <p v-if="googleFailed" role="status" class="bg-card mt-4 flex gap-2 rounded-md border px-3 py-2.5 text-sm">
            <TriangleAlertIcon class="text-warning mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ t('auth.googleFailed') }}
          </p>
          <div class="mt-6">
            <GoogleButton />
            <p :class="orLine">{{ t('auth.or') }}</p>
          </div>
          <div class="grid gap-4">
            <AuthForm :fields="[emailField, passwordField]" :button="t('auth.login.button')" :busy-label="t('auth.login.busy')" :submit="submitLogin">
              <AuthField id="email" ref="emailField" v-model="auth.email" :label="t('auth.email')" type="email" autocomplete="email" :check="emailProblem" />
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.password')" type="password" autocomplete="current-password" :check="passwordProblem">
                <template #aside>
                  <button type="button" :class="forgotLink" @click="toForgot">{{ t('auth.login.forgot') }}</button>
                </template>
              </AuthField>
            </AuthForm>
            <p class="text-muted-foreground text-center text-sm">
              {{ t('auth.login.newHere') }} <button type="button" :class="link" @click="toRegister">{{ t('auth.login.create') }}</button>
            </p>
            <p :class="privacyLine">{{ t('auth.privacyLogin') }}<a :href="privacyUrl" target="_blank" rel="noopener" :class="privacyLink">{{ t('auth.privacy') }}</a>{{ t('auth.privacyEnd') }}</p>
          </div>
        </template>

        <!-- Create account -->
        <template v-else-if="authView === 'register'">
          <p class="text-muted-foreground mt-1">{{ t('auth.register.sub') }}</p>
          <div class="mt-6">
            <GoogleButton />
            <p :class="orLine">{{ t('auth.or') }}</p>
          </div>
          <div class="grid gap-4">
            <AuthForm :fields="[nameField, emailField, passwordField]" :button="t('auth.register.button')" :busy-label="t('auth.register.busy')" :submit="submitRegister">
              <AuthField id="name" ref="nameField" v-model="auth.name" :label="t('auth.name')" autocomplete="name" :check="nameProblem" />
              <AuthField id="email" ref="emailField" v-model="auth.email" :label="t('auth.email')" type="email" autocomplete="email" :check="emailProblem" />
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.password')" type="password" autocomplete="new-password" :check="newPasswordProblem" rules />
            </AuthForm>
            <p class="text-muted-foreground text-center text-sm">
              {{ t('auth.register.have') }} <button type="button" :class="link" @click="goAuth('login')">{{ t('auth.register.login') }}</button>
            </p>
            <p :class="privacyLine">{{ t('auth.privacyRegister') }}<a :href="privacyUrl" target="_blank" rel="noopener" :class="privacyLink">{{ t('auth.privacy') }}</a>{{ t('auth.privacyEnd') }}</p>
          </div>
        </template>

        <!-- Check your email (after Create account) -->
        <template v-else-if="authView === 'check-email'">
          <p class="text-muted-foreground mt-1">{{ t('auth.checkEmail.sub', { email: auth.email }) }}</p>
          <div class="mt-6 grid gap-3">
            <ResendButton :send="() => resendConfirmation(auth.email)" />
            <p class="text-muted-foreground text-sm">
              {{ t('auth.checkEmail.wrong') }} <button type="button" :class="link" @click="goAuth('register')">{{ t('auth.checkEmail.change') }}</button>
            </p>
            <p class="text-sm"><button type="button" :class="link" @click="goAuth('login')">{{ t('auth.backToLogin') }}</button></p>
          </div>
        </template>

        <!-- Reset your password -->
        <template v-else-if="authView === 'forgot'">
          <p class="text-muted-foreground mt-1">{{ t('auth.forgot.sub') }}</p>
          <div class="mt-6 grid gap-4">
            <AuthForm :fields="[emailField]" :button="t('auth.forgot.button')" :busy-label="t('auth.forgot.busy')" :submit="submitForgot">
              <AuthField id="email" ref="emailField" v-model="auth.email" :label="t('auth.email')" type="email" autocomplete="email" :check="emailProblem" />
            </AuthForm>
            <p class="text-sm"><button type="button" :class="link" @click="goAuth('login')">{{ t('auth.backToLogin') }}</button></p>
          </div>
        </template>

        <!-- Check your email (reset) -->
        <template v-else-if="authView === 'forgot-sent'">
          <p class="text-muted-foreground mt-1">{{ t('auth.forgotSent.sub', { email: auth.email }) }}</p>
          <div class="mt-6 grid gap-3">
            <ResendButton :send="() => sendReset(auth.email)" />
            <p class="text-sm"><button type="button" :class="link" @click="goAuth('login')">{{ t('auth.backToLogin') }}</button></p>
          </div>
        </template>

        <!-- Set a new password -->
        <template v-else>
          <p class="text-muted-foreground mt-1">{{ sessionEmail ? t('auth.reset.subFor', { email: sessionEmail }) : t('auth.reset.sub') }}</p>
          <div class="mt-6 grid gap-4">
            <AuthForm :fields="[passwordField]" :button="t('auth.reset.button')" :busy-label="t('auth.reset.busy')" :submit="submitReset">
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.newPassword')" type="password" autocomplete="new-password" :check="newPasswordProblem" rules />
            </AuthForm>
          </div>
        </template>

      </div>
    </main>
  </div>
</template>
