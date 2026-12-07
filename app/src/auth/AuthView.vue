<script setup lang="ts">
// The login screens (step 6b; layout as html-prototype/, owner 7 Dec 2026): two columns from 1024 px, the brand side on the
// left (app name, line, a sample Balance tile from the new model), the form on the right; phones: the form only with the
// app name on top. Light/dark button top right. Screens: Log in, Create account, Check your email, Reset your password,
// Check your email (reset), Set a new password. All simulated until step 9 (budget/account.ts).
import { computed, nextTick, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { ArrowRightToLineIcon, CircleCheckIcon, MoonIcon, SunIcon, WalletIcon } from '@/components/icons'
import { t } from '@/i18n'
import { isDark, toggleTheme } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { knownName, logIn } from '@/budget/account'
import AuthField from './AuthField.vue'
import AuthForm, { type Problem } from './AuthForm.vue'
import GoogleButton from './GoogleButton.vue'
import ResendButton from './ResendButton.vue'
import { auth, authView, goAuth, isTest, setTitle } from './authState'
import { emailProblem, nameProblem, newPasswordProblem, passwordProblem } from './checks'

type Field = InstanceType<typeof AuthField>
const nameField = ref<Field>()
const emailField = ref<Field>()
const passwordField = ref<Field>()
const password = ref('')

const notice = ref('')
const heading = ref<HTMLElement>()
const title = computed(() => {
  const v = authView.value
  return t(`auth.${v === 'check-email' ? 'checkEmail' : v === 'forgot-sent' ? 'forgotSent' : v}.title`)
})
// Every screen change: title in the tab, the notice (shown once), focus on the heading for screen readers.
watch(
  authView,
  async (v) => {
    setTitle(title.value)
    password.value = ''
    notice.value = v === 'login' ? auth.notice : ''
    auth.notice = ''
    await nextTick()
    heading.value?.focus({ preventScroll: true })
  },
  { immediate: true },
)

const offline = (): Problem => ({ message: t('auth.offline') })

function submitLogin(): Problem | void {
  if (isTest(auth.email, 'wrong')) return { message: t('auth.wrong') }
  if (isTest(auth.email, 'unconfirmed'))
    return { message: t('auth.unconfirmed'), action: { label: t('auth.sendLinkAgain'), run: () => goAuth('check-email') } }
  if (isTest(auth.email, 'offline')) return offline()
  logIn(auth.email, knownName(auth.email) || auth.name)
}
function submitRegister(): Problem | void {
  if (isTest(auth.email, 'offline')) return offline()
  goAuth('check-email')
}
function submitForgot(): Problem | void {
  if (isTest(auth.email, 'offline')) return offline()
  goAuth('forgot-sent')
}
function submitReset(): Problem | void {
  auth.notice = t('auth.reset.done')
  goAuth('login')
}
function toForgot() {
  goAuth('forgot')
}
function toRegister() {
  goAuth('register')
}

const sample = { now: formatMoney(421000, 'PLN', { short: true }), end: formatMoney(183000, 'PLN', { short: true }) }
const link = 'text-foreground font-medium underline decoration-muted-foreground/60 underline-offset-4 hover:decoration-foreground focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3'
</script>

<template>
  <div class="relative grid min-h-dvh lg:grid-cols-2">
    <!-- brand side (computers) -->
    <aside class="bg-muted/60 hidden flex-col justify-between border-r p-10 lg:flex" aria-hidden="true">
      <p class="font-semibold">{{ t('app.name') }}</p>
      <div class="max-w-md">
        <p class="text-3xl leading-tight font-semibold tracking-tight">{{ t('auth.brandLine') }}</p>
        <p class="text-muted-foreground mt-3">{{ t('auth.brandLead') }}</p>
        <div class="bg-card text-card-foreground mt-8 w-64 rounded-lg border p-3 shadow-xs">
          <p class="flex items-center gap-1.5">
            <WalletIcon class="text-quiet-icon size-4" />
            <span class="text-[10px] font-semibold">{{ t('auth.sampleTitle') }}</span>
          </p>
          <p class="text-figure mt-1 text-2xl font-bold tabular-nums">{{ sample.now }}</p>
          <p class="text-muted-foreground mt-1 flex items-center gap-1 text-xs tabular-nums">
            <ArrowRightToLineIcon class="text-quiet-icon size-3.5" />
            {{ t('auth.sampleForecast') }} {{ sample.end }}
          </p>
        </div>
      </div>
      <span />
    </aside>

    <Button variant="ghost" size="icon" class="absolute top-3 right-3" @click="toggleTheme">
      <SunIcon v-if="isDark" />
      <MoonIcon v-else />
      <span class="sr-only">{{ isDark ? t('header.themeToLight') : t('header.themeToDark') }}</span>
    </Button>

    <main class="flex flex-col items-center px-4 pt-16 pb-10 sm:justify-center sm:pt-10">
      <div class="w-full max-w-sm">
        <p class="mb-8 font-semibold lg:hidden">{{ t('app.name') }}</p>
        <h1 ref="heading" tabindex="-1" class="text-2xl font-semibold tracking-tight outline-none">{{ title }}</h1>

        <!-- Log in -->
        <template v-if="authView === 'login'">
          <p class="text-muted-foreground mt-1">{{ t('auth.login.sub') }}</p>
          <p v-if="notice" role="status" class="bg-card mt-4 flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm">
            <CircleCheckIcon class="text-done size-4 shrink-0" aria-hidden="true" />{{ notice }}
          </p>
          <div class="mt-6 grid gap-4">
            <GoogleButton />
            <p class="text-muted-foreground flex items-center gap-3 text-xs before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{{ t('auth.or') }}</p>
            <AuthForm :fields="[emailField, passwordField]" :button="t('auth.login.button')" :busy-label="t('auth.login.busy')" :submit="submitLogin">
              <AuthField id="email" ref="emailField" v-model="auth.email" :label="t('auth.email')" type="email" autocomplete="email" :check="emailProblem" />
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.password')" type="password" autocomplete="current-password" :check="passwordProblem">
                <template #aside>
                  <button type="button" class="text-sm" :class="link" @click="toForgot">{{ t('auth.login.forgot') }}</button>
                </template>
              </AuthField>
            </AuthForm>
            <p class="text-muted-foreground text-sm">
              {{ t('auth.login.newHere') }} <button type="button" :class="link" @click="toRegister">{{ t('auth.login.create') }}</button>
            </p>
          </div>
        </template>

        <!-- Create account -->
        <template v-else-if="authView === 'register'">
          <p class="text-muted-foreground mt-1">{{ t('auth.register.sub') }}</p>
          <div class="mt-6 grid gap-4">
            <GoogleButton />
            <p class="text-muted-foreground flex items-center gap-3 text-xs before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{{ t('auth.or') }}</p>
            <AuthForm :fields="[nameField, emailField, passwordField]" :button="t('auth.register.button')" :busy-label="t('auth.register.busy')" :submit="submitRegister">
              <AuthField id="name" ref="nameField" v-model="auth.name" :label="t('auth.name')" autocomplete="name" :check="nameProblem" />
              <AuthField id="email" ref="emailField" v-model="auth.email" :label="t('auth.email')" type="email" autocomplete="email" :check="emailProblem" />
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.password')" type="password" autocomplete="new-password" :check="newPasswordProblem" rules />
            </AuthForm>
            <p class="text-muted-foreground text-sm">
              {{ t('auth.register.have') }} <button type="button" :class="link" @click="goAuth('login')">{{ t('auth.register.login') }}</button>
            </p>
          </div>
        </template>

        <!-- Check your email (after Create account) -->
        <template v-else-if="authView === 'check-email'">
          <p class="text-muted-foreground mt-1">{{ t('auth.checkEmail.sub', { email: auth.email }) }}</p>
          <div class="mt-6 grid gap-3">
            <ResendButton />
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
            <ResendButton />
            <p class="text-sm"><button type="button" :class="link" @click="goAuth('login')">{{ t('auth.backToLogin') }}</button></p>
          </div>
        </template>

        <!-- Set a new password -->
        <template v-else>
          <p class="text-muted-foreground mt-1">{{ auth.email ? t('auth.reset.subFor', { email: auth.email }) : t('auth.reset.sub') }}</p>
          <div class="mt-6 grid gap-4">
            <AuthForm :fields="[passwordField]" :button="t('auth.reset.button')" :busy-label="t('auth.reset.busy')" :submit="submitReset">
              <AuthField id="password" ref="passwordField" v-model="password" :label="t('auth.newPassword')" type="password" autocomplete="new-password" :check="newPasswordProblem" rules />
            </AuthForm>
          </div>
        </template>

        <!-- Prototype note: what is simulated, the link from the email, the test addresses -->
        <aside :aria-label="t('auth.proto.label')" class="bg-muted/60 text-muted-foreground mt-10 grid gap-2 rounded-md border border-dashed p-3 text-xs">
          <p><b class="text-foreground font-semibold">{{ t('auth.proto.title') }}</b> {{ t('auth.proto.text') }}</p>
          <div v-if="authView === 'check-email' || authView === 'forgot-sent'">
            <Button
              type="button"
              variant="outline"
              size="sm"
              @click="authView === 'check-email' ? logIn(auth.email, auth.name) : goAuth('reset')"
            >
              {{ t('auth.proto.openLink') }}
            </Button>
          </div>
          <details v-if="authView === 'login'">
            <summary class="text-foreground cursor-pointer font-medium">{{ t('auth.proto.errors') }}</summary>
            <p class="mt-1.5">{{ t('auth.proto.errorsIntro') }}</p>
            <ul class="mt-1 list-disc pl-4">
              <li>{{ t('auth.proto.wrong') }}</li>
              <li>{{ t('auth.proto.unconfirmed') }}</li>
              <li>{{ t('auth.proto.offline') }}</li>
            </ul>
            <p class="mt-1">{{ t('auth.proto.other') }}</p>
          </details>
        </aside>
      </div>
    </main>
  </div>
</template>
