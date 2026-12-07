<script setup lang="ts">
// A group section's "Categories" view (owner, 6 Dec 2026; replaces the Plan table in the chart box; only groups with `plan`):
// Category / Progress / Total / Plan / Left. The whole group's numbers and the bar's legend sit in the section header.
// Calm (owner, 6 Dec 2026): rows in one style, 13 px regular (only a negative Left is red, a plan has a dotted underline);
// 12 px muted column headers; wide name and bar columns,
// the three number columns close together; plain word column headers.
// - Progress: ProgressBar (Paid / To pay / Left in plan).
// - Plan: PlanCell (click to change for this month, ↺ = back to the default).
// - Left: the strongest number; below zero red for spending groups. Savings: plan − deposits, stops at 0.
// Phones: the name takes the whole first line (never broken mid-word); bar and numbers share the second line.
// Only categories with items or a plan this month show; "Show all categories" lists the rest so a plan can be set on them.
import { computed, ref } from 'vue'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { categoriesFor, prefs, visibleCategories } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import ProgressBar from './ProgressBar.vue'
import PlanCell from './PlanCell.vue'
import { categoryRow, leftOf } from './planRows'

const props = defineProps<{ group: Group; month: string }>()
const money = (v: number) => formatMoney(v, prefs.currency, { symbol: false })

const showAll = ref(false)
const visible = computed(() => visibleCategories(props.group, props.month))
const hidden = computed(() => categoriesFor(props.group, props.month).filter((c) => !visible.value.includes(c)))
const rows = computed(() => (showAll.value ? [...visible.value, ...hidden.value] : visible.value).map((c) => categoryRow(props.month, c)))

// one grid for the whole table; header and rows are subgrids, so each number column is as wide as its widest value (same
// in every row) and all gaps are equal and small (owner, 6 Dec 2026): on phones the bar gets the rest of the line.
const cols = 'grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-x-2 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_auto_auto_auto] md:gap-x-4'
// the ↺ place next to plans is kept only when some row shows ↺
const slot = computed(() => rows.value.some((r) => r.own))
const sub = 'col-span-full grid grid-cols-subgrid'

</script>

<template>
  <div class="text-[13px]">
    <p v-if="!rows.length" class="text-muted-foreground px-2 py-2">{{ t('cats.empty') }}</p>
    <template v-else>
      <div role="table" :class="cols" :aria-label="t('cats.label', { group: t(`groups.${group}`) })">
        <div role="row" :class="[sub, 'text-muted-foreground items-center px-2 pb-1 text-xs']">
          <span role="columnheader">{{ t('cats.category') }}</span>
          <span role="columnheader" class="hidden md:block">{{ t('cats.progress') }}</span>
          <span role="columnheader" class="text-right">{{ t('cats.total') }}</span>
          <span role="columnheader" class="text-right" :class="slot && 'pr-6'">{{ t('cats.plan') }}</span>
          <span role="columnheader" class="text-right">{{ t('cats.left') }}</span>
        </div>
        <div :class="[sub, 'divide-border/50 divide-y']">
          <div v-for="r in rows" :key="r.key" role="row" :class="[sub, 'items-center gap-y-1 rounded-md px-2 py-2 md:py-1.5']">
            <span role="cell" class="col-span-full min-w-0 break-words md:col-span-1">{{ r.name }}</span>
            <span role="cell" class="min-w-0 md:pr-4"><ProgressBar :row="r" /></span>
            <span role="cell" class="text-right tabular-nums">{{ money(r.used) }}</span>
            <span role="cell" data-tour="plan"><PlanCell :row="r" :month="month" :keep-slot="slot" /></span>
            <span role="cell" class="text-right tabular-nums" :class="(leftOf(r) ?? 0) < 0 && 'text-destructive'">
              <template v-if="leftOf(r) !== undefined">{{ money(leftOf(r)!) }}</template>
              <span v-else class="text-muted-foreground" :aria-label="t('cats.noPlan')">–</span>
            </span>
          </div>
        </div>
      </div>
    </template>
    <button
      v-if="hidden.length"
      type="button"
      class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 mt-1 rounded-md px-2 py-1.5 text-xs outline-none focus-visible:ring-3"
      :aria-expanded="showAll"
      @click="showAll = !showAll"
    >
      {{ showAll ? t('cats.showLess') : t('cats.showAll', { n: hidden.length }) }}
    </button>
  </div>
</template>
