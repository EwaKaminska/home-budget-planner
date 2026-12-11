<script setup lang="ts">
// The password rules ticking off while typing (owner, 11 Dec 2026: 5 hints in 2 columns). Used by the login screens
// (Create account, Set a new password) and Settings › Profile, so they always look and read the same.
import { CheckIcon, CircleIcon } from '@/components/icons'
import { t } from '@/i18n'
import { PASSWORD_RULES } from '@/auth/checks'

defineProps<{ id: string; value: string }>()
</script>

<template>
  <ul :id="id" :aria-label="t('auth.rulesLabel')" class="text-muted-foreground grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
    <li v-for="r in PASSWORD_RULES" :key="r.key" class="flex items-center gap-1.5" :class="r.test(value) && 'text-foreground'">
      <CheckIcon v-if="r.test(value)" class="text-done size-3.5 shrink-0" aria-hidden="true" />
      <CircleIcon v-else class="size-3.5 shrink-0" aria-hidden="true" />
      {{ t(`auth.rules.${r.key}`) }}
      <span class="sr-only">({{ r.test(value) ? t('auth.ruleMet') : t('auth.ruleMissing') }})</span>
    </li>
  </ul>
</template>
