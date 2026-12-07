<script setup lang="ts">
// "Structure": where the money goes out, Expenses, Bills, Debt, Savings (deposits). A switch (in ChartBox) picks Paid only
// or Total = paid + to pay (owner, 6 Dec 2026); savings count as paid from their date.
// Ring with 2px gaps; the legend carries the names, amounts and percents, so color is never the only cue.
import { computed, ref } from 'vue'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { prefs, totals } from '@/budget/store'
import { formatMoney } from '@/budget/money'

const props = defineProps<{ month: string }>()
const scope = computed(() => prefs.structureScope ?? 'total')
const tot = computed(() => (scope.value === 'paid' ? totals(props.month).done : totals(props.month)))
const centerLabel = computed(() => t(scope.value === 'paid' ? 'chart.outflows' : 'chart.outflowsTotal'))
const money = (v: number) => formatMoney(Math.round(v / 100) * 100, prefs.currency, { short: true }) // whole units in the chart

const ORDER = ['expenses', 'bills', 'debt', 'savings'] as const // fixed order, checked for color blindness as neighbors
const slices = computed(() => {
  const values: Record<(typeof ORDER)[number], number> = {
    expenses: tot.value.expenses, bills: tot.value.bills, debt: tot.value.debt, savings: tot.value.deposits, // deposits; a withdrawal counts as money in (Income), as in the tiles
  }
  const sum = ORDER.reduce((s, g) => s + values[g], 0)
  let start = 0
  return {
    sum,
    list: ORDER.map((g) => {
      const share = sum ? values[g] / sum : 0
      const s = { group: g as Group, value: values[g], share, start }
      start += share
      return s
    }),
  }
})

const pct = (share: number) => (share * 100 < 1 && share > 0 ? '<1%' : Math.round(share * 100) + '%')

const R = 52
const W = 16
const C = 2 * Math.PI * R
const GAP = 2 // px of surface between slices
const hover = ref<Group | null>(null)
const stroke: Record<string, string> = { expenses: 'stroke-expenses', bills: 'stroke-bills', debt: 'stroke-debt', savings: 'stroke-savings' }
const fill: Record<string, string> = { expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' }
const visible = computed(() => slices.value.list.filter((s) => s.value > 0))
</script>

<template>
  <div>
    <p v-if="!slices.sum" class="text-muted-foreground py-6 text-center text-sm">{{ t(scope === 'paid' ? 'chart.noOutflows' : 'chart.noOutflowsTotal') }}</p>
    <!-- larger ring on top, smaller legend under it (owner, 6 Dec 2026) -->
    <div v-else class="flex flex-col items-center gap-4">
      <div class="relative size-44 shrink-0">
        <svg viewBox="0 0 128 128" class="size-full -rotate-90" role="img" :aria-label="centerLabel + ': ' + money(slices.sum)">
          <circle cx="64" cy="64" :r="R" fill="none" class="stroke-muted" :stroke-width="W" />
          <circle
            v-for="s in visible"
            :key="s.group"
            cx="64"
            cy="64"
            :r="R"
            fill="none"
            :class="[stroke[s.group], hover && hover !== s.group ? 'opacity-40' : '']"
            class="transition-opacity"
            :stroke-width="hover === s.group ? W + 4 : W"
            :stroke-dasharray="`${Math.max(0.5, s.share * C - (visible.length > 1 ? GAP : 0))} ${C}`"
            :stroke-dashoffset="-s.start * C"
            @mouseenter="hover = s.group"
            @mouseleave="hover = null"
          />
        </svg>
        <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <template v-if="hover">
            <span class="text-muted-foreground text-[11px]">{{ t(`groups.${hover}`) }}</span>
            <span class="text-base font-semibold tabular-nums">{{ money(slices.list.find((s) => s.group === hover)!.value) }}</span>
            <span class="text-muted-foreground text-[11px]">{{ pct(slices.list.find((s) => s.group === hover)!.share) }}</span>
          </template>
          <template v-else>
            <span class="text-muted-foreground text-[11px]">{{ centerLabel }}</span>
            <span class="text-base font-semibold tabular-nums">{{ money(slices.sum) }}</span>
          </template>
        </div>
      </div>
      <ul class="w-full min-w-0 space-y-1 text-xs">
        <li
          v-for="s in slices.list"
          :key="s.group"
          class="flex items-center gap-2 rounded-sm px-1"
          :class="hover === s.group && 'bg-muted'"
          @mouseenter="hover = s.value ? s.group : null"
          @mouseleave="hover = null"
        >
          <span class="size-2 shrink-0 rounded-full" :class="fill[s.group]" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate">{{ t(`groups.${s.group}`) }}</span>
          <span class="tabular-nums">{{ money(s.value) }}</span>
          <span class="text-muted-foreground w-9 text-right text-[11px] tabular-nums">{{ pct(s.share) }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
