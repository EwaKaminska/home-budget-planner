<script setup lang="ts">
// Chart box: charts only (owner, 6 Dec 2026). The switch shows once there is more than one chart; the last choice is remembered.
import { t } from '@/i18n'
import { chartView, prefs } from '@/budget/store'
import type { ChartView, StructureScope } from '@/budget/store'
import DonutChart from './DonutChart.vue'
import BalanceChart from './BalanceChart.vue'

defineProps<{ month: string }>()
const views: ChartView[] = ['structure', 'balance']
const scopes: StructureScope[] = ['total', 'paid']
</script>

<template>
  <section class="bg-card rounded-lg border p-3" :aria-label="t('chart.label')">
    <div class="mb-3 flex items-center justify-between gap-2">
    <div v-if="views.length > 1" class="bg-muted inline-flex rounded-md p-0.5" role="radiogroup" :aria-label="t('chart.label')">
      <button
        v-for="v in views"
        :key="v"
        type="button"
        role="radio"
        :aria-checked="chartView === v"
        class="aria-checked:bg-card aria-checked:text-foreground text-muted-foreground focus-visible:ring-ring/50 rounded-sm px-3 py-1 text-sm font-medium outline-none aria-checked:shadow-xs focus-visible:ring-3"
        @click="chartView = v"
      >
        {{ t(`chart.${v}`) }}
      </button>
    </div>
    <!-- Structure: Total (paid + to pay) or Paid only (owner, 6 Dec 2026) -->
    <div v-if="chartView === 'structure'" class="ml-auto inline-flex rounded-md border p-0.5" role="radiogroup" :aria-label="t('chart.scope')">
      <button
        v-for="s in scopes"
        :key="s"
        type="button"
        role="radio"
        :aria-checked="(prefs.structureScope ?? 'total') === s"
        class="aria-checked:bg-muted aria-checked:text-foreground text-muted-foreground focus-visible:ring-ring/50 rounded-sm px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-3"
        @click="prefs.structureScope = s"
      >
        {{ t(`chart.scopes.${s}`) }}
      </button>
    </div>
    </div>
    <DonutChart v-if="chartView === 'structure'" :month="month" />
    <BalanceChart v-else :month="month" />
  </section>
</template>
