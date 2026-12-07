<script setup lang="ts">
// The design system page (/design-system) exists only on the local dev server:
// import.meta.env.DEV is false in the build, so the page is left out of it.
// Logged out: the login screens (/login, /register…); logged in: the app. Login is simulated until step 9.
import { defineAsyncComponent, watch } from 'vue'
import AppShell from './AppShell.vue'
import AuthView from './auth/AuthView.vue'
import { loggedIn } from './budget/account'
import { authView, authViewOf } from './auth/authState'
import { t } from './i18n'

const DesignSystemPage =
  import.meta.env.DEV && location.pathname.startsWith('/design-system')
    ? defineAsyncComponent(() => import('./design-system/DesignSystemPage.vue'))
    : null

// Keep the address in step with the state: the app never shows under /login, the login screens never under /year.
// flush 'sync': the address changes before the app's pages read it.
watch(
  loggedIn,
  (inside) => {
    if (DesignSystemPage) return
    const onAuth = authViewOf(location.pathname)
    if (inside && onAuth) history.replaceState(null, '', '/')
    if (!inside && !onAuth) {
      authView.value = 'login'
      history.replaceState(null, '', '/login')
    }
    if (inside) document.title = t('app.name')
  },
  { immediate: true, flush: 'sync' },
)
</script>

<template>
  <component :is="DesignSystemPage" v-if="DesignSystemPage" />
  <AppShell v-else-if="loggedIn" />
  <AuthView v-else />
</template>
