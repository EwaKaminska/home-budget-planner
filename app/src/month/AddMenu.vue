<script setup lang="ts">
// "+ Add transaction ▾" (owner, 6 Dec 2026): one filled button with a menu of the five groups, no window.
// Choosing a group opens the usual inline form in that section (where its own "+ Add" opens it).
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ChevronDownIcon, PlusIcon } from '@/components/icons'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { GROUPS } from '@/budget/types'

defineOptions({ inheritAttrs: false }) // classes go to the button
defineProps<{ side?: 'top' | 'bottom' }>()
const emit = defineEmits<{ add: [group: Group] }>()
const dot: Record<Group, string> = { income: 'bg-income', expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' }
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button size="lg" v-bind="$attrs">
        <PlusIcon data-icon="inline-start" />
        {{ t('addMenu.button') }}
        <ChevronDownIcon data-icon="inline-end" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" :side="side ?? 'bottom'" class="w-48">
      <DropdownMenuItem v-for="g in GROUPS" :key="g" @select="emit('add', g)">
        <span class="size-2.5 shrink-0 rounded-full" :class="dot[g]" aria-hidden="true" />
        {{ t(`groups.${g}`) }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
