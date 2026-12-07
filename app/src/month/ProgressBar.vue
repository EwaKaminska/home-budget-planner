<script setup lang="ts">
// A plan bar in three steps (owner, 6 Dec 2026), so it's clear why it isn't full: Paid (solid group color), To pay
// (group color, striped), Left in plan (gray). Its end = the plan, or the Total when there is none or when it's over the
// plan (then a dark tick marks where the plan ends). Hover shows the amounts; screen readers get them as text.
import { computed } from 'vue'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { t } from '@/i18n'
import { prefs } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import type { PlanRow } from './planRows'
import { fillsUp, groupFill, groupInk, stepWords, stripes } from './planRows'

const props = defineProps<{ row: PlanRow }>()
const money = (v: number) => formatMoney(v, prefs.currency, { symbol: false })
const end = computed(() => Math.max(props.row.plan ?? 0, props.row.used))
const pct = (v: number) => `${end.value ? Math.min(100, (v / end.value) * 100) : 0}%`
const over = computed(() => !!props.row.plan && props.row.used > props.row.plan)
const text = computed(() => {
  const r = props.row
  const w = stepWords(r.group)
  const parts = [`${w.done} ${money(r.paid)}`, `${w.open} ${money(r.used - r.paid)}`]
  if (r.plan) parts.push(over.value && !fillsUp(r.group) ? `${t('month.details.over')} ${money(r.used - r.plan)}` : `${w.left} ${money(Math.max(0, r.plan - r.used))}`)
  return parts.join(' · ')
})
</script>

<template>
  <span class="block min-w-0">
    <Tooltip :delay-duration="200">
      <TooltipTrigger as-child>
        <span class="relative block py-1.5">
          <span class="bg-muted flex h-1.5 overflow-hidden rounded-full">
            <span class="h-full" :class="groupFill[row.group]" :style="{ width: pct(row.paid) }" />
            <span class="h-full" :class="[groupInk[row.group], row.paid > 0 && 'ml-0.5']" :style="{ width: pct(row.used - row.paid), ...stripes }" />
          </span>
          <span v-if="over" class="bg-foreground absolute top-0.5 bottom-0.5 w-0.5 rounded-full" :style="{ left: pct(row.plan!) }" aria-hidden="true" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{{ text }}</TooltipContent>
    </Tooltip>
    <span class="sr-only">{{ text }}</span>
  </span>
</template>
