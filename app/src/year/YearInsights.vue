<script setup lang="ts">
// Insights (owner's idea 3, 7 Dec 2026, after v1): short facts from finished months of the year. A month name opens it.
import { computed } from 'vue'
import { TriangleAlertIcon } from '@/components/icons'
import { t } from '@/i18n'
import { dateLocale } from '@/i18n'
import { prefs } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { parseDate } from '@/budget/dates'
import type { YearStats } from '@/budget/year'

const props = defineProps<{ stats: YearStats }>()
const emit = defineEmits<{ openMonth: [string] }>()
const money = (v: number) => formatMoney(Math.round(v / 100) * 100, prefs.currency, { short: true })
const monthName = (m: string) => parseDate(m + '-01').toLocaleDateString(dateLocale(), { month: 'long' })
const monthShort = (m: string) => parseDate(m + '-01').toLocaleDateString(dateLocale(), { month: 'short' })
const ins = computed(() => props.stats.insights)
const rate = computed(() => (ins.value.savingsRate === undefined ? '' : `${String(ins.value.savingsRate).replace('.', ',')}%`))
const link = 'hover:text-primary focus-visible:ring-ring/50 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3'
</script>

<template>
  <section class="bg-card rounded-lg border p-3" :aria-labelledby="'year-insights-title'">
    <h2 id="year-insights-title" class="text-sm font-semibold">{{ t('year.insights.title') }}</h2>
    <p v-if="!ins.finished" class="text-muted-foreground mt-2 text-sm">{{ t('year.insights.none', { year: stats.year }) }}</p>
    <ul v-else class="mt-1 divide-y">
      <li class="py-2.5">
        <p class="text-muted-foreground text-xs">{{ t('year.insights.avg') }}</p>
        <p class="text-figure text-lg font-semibold tabular-nums">{{ money(ins.avgSpending!) }}</p>
        <p class="text-muted-foreground text-xs">{{ ins.finished === 1 ? t('year.insights.avgNote1') : t('year.insights.avgNote', { n: ins.finished }) }}</p>
      </li>
      <li class="py-2.5">
        <p class="text-muted-foreground text-xs">{{ t('year.insights.top') }}</p>
        <p class="text-figure text-lg font-semibold">
          <button type="button" :class="link" @click="emit('openMonth', ins.topMonth!.month)">{{ monthName(ins.topMonth!.month) }}</button>
        </p>
        <p class="text-muted-foreground text-xs tabular-nums">{{ t('year.insights.topNote', { amount: money(ins.topMonth!.spending) }) }}</p>
      </li>
      <li class="py-2.5">
        <p class="text-muted-foreground text-xs">{{ t('year.insights.over') }}</p>
        <p class="text-lg font-semibold tabular-nums" :class="ins.overIncome.length ? 'text-destructive' : 'text-figure'">{{ ins.overIncome.length }}</p>
        <p class="text-muted-foreground text-xs">
          <template v-if="!ins.overIncome.length">{{ t('year.insights.overNone') }}</template>
          <template v-else>
            <template v-for="(m, i) in ins.overIncome" :key="m">
              <button type="button" :class="link" @click="emit('openMonth', m)">{{ monthShort(m) }}</button><span v-if="i < ins.overIncome.length - 1">, </span>
            </template>
          </template>
        </p>
      </li>
      <li v-if="rate" class="py-2.5">
        <p class="text-muted-foreground text-xs">{{ t('year.insights.rate') }}</p>
        <p class="text-figure text-lg font-semibold tabular-nums">{{ rate }}</p>
        <p class="text-muted-foreground text-xs">{{ t('year.insights.rateNote') }}</p>
      </li>
      <li class="py-2.5">
        <p class="text-muted-foreground flex items-center gap-1 text-xs">
          {{ t('year.insights.everyday') }}<TriangleAlertIcon v-if="ins.everydayMonths.length" class="text-warning size-3" aria-hidden="true" />
        </p>
        <p class="text-muted-foreground mt-0.5 text-xs">
          <template v-if="!ins.everydayMonths.length">{{ t('year.insights.everydayNone') }}</template>
          <template v-else>
            <template v-for="(m, i) in ins.everydayMonths" :key="m">
              <button type="button" :class="[link, 'text-foreground']" @click="emit('openMonth', m)">{{ monthShort(m) }}</button><span v-if="i < ins.everydayMonths.length - 1">, </span>
            </template>
          </template>
        </p>
      </li>
    </ul>
  </section>
</template>
