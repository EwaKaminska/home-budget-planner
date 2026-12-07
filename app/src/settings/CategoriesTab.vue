<script setup lang="ts">
// Settings › Categories: one card per group.
import { ref } from 'vue'
import { t } from '@/i18n'
import { GROUPS } from '@/budget/types'
import GroupCategories from './GroupCategories.vue'
import MoveDialog from './MoveDialog.vue'
import type { MoveRequest } from './MoveDialog.vue'

const request = ref<MoveRequest | null>(null)
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-muted-foreground max-w-prose text-sm">{{ t('settings.categories.intro') }}</p>
    <div class="grid items-start gap-4 lg:grid-cols-2">
      <GroupCategories v-for="g in GROUPS" :key="g" :group="g" @move="(r) => (request = r)" />
    </div>
    <MoveDialog :request="request" @close="request = null" />
  </div>
</template>
