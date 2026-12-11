<script setup lang="ts">
// The design system page (/design-system) exists only on the local dev server:
// import.meta.env.DEV is false in the build, so the page is left out of it.
// Logged out: the login screens (/login, /register…); logged in: the app (Supabase Auth, step 9: budget/account.ts).
// Opened from a reset link: "Set a new password" (/reset). An account in the trash: the restore screen. While the
// remembered session is read (a moment): nothing.
import { defineAsyncComponent, watch } from 'vue'
import AppShell from './AppShell.vue'
import AuthView from './auth/AuthView.vue'
import { loggedIn, phase } from './budget/account'
import { authView, authViewOf } from './auth/authState'
import { t } from './i18n'

const DesignSystemPage =
  import.meta.env.DEV && location.pathname.startsWith('/design-system')
    ? defineAsyncComponent(() => import('./design-system/DesignSystemPage.vue'))
    : null

// Keep the address in step with the state: the app never shows under /login, the login screens never under /year.
// flush 'sync': the address changes before the app's pages read it.
watch(
  phase,
  (p) => {
    if (DesignSystemPage || p === 'loading') return
    const onAuth = authViewOf(location.pathname)
    const go = (path: string) => history.replaceState(null, '', path)
    if (p === 'in') {
      if (onAuth) go('/')
      document.title = t('app.name')
    } else if (p === 'recovery') {
      authView.value = 'reset'
      go('/reset')
    } else if (p === 'deleted') {
      go('/login')
    } else if (!onAuth || onAuth === 'reset') {
      // logged out: any app address, or /reset without a reset link, opens Log in
      authView.value = 'login'
      go('/login')
    }
  },
  { immediate: true, flush: 'sync' },
)
</script>

<template>
  <component :is="DesignSystemPage" v-if="DesignSystemPage" />
  <template v-else-if="phase !== 'loading'">
    <AppShell v-if="loggedIn" />
    <AuthView v-else />
  </template>
</template>
