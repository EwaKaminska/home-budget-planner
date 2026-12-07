<script setup lang="ts">
// The design system page (/design-system) exists only on the local dev server:
// import.meta.env.DEV is false in the build, so the page is left out of it.
import { defineAsyncComponent } from 'vue'
import AppShell from './AppShell.vue'

const DesignSystemPage =
  import.meta.env.DEV && location.pathname.startsWith('/design-system')
    ? defineAsyncComponent(() => import('./design-system/DesignSystemPage.vue'))
    : null
</script>

<template>
  <component :is="DesignSystemPage" v-if="DesignSystemPage" />
  <AppShell v-else />
</template>
