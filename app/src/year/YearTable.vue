<script setup lang="ts">
// Table of the year's months (v1's "Month by month", on the v2 model): Month / Income / Expenses / Bills / Debt / Savings /
// End of month, and a Year row. Amounts are Totals (paid + to pay; Savings = deposits), as in the Month page's section
// headers; an amount that includes a forecast (repeating items not created yet) is gray, its split in a tooltip.
// A month name opens that month. Phones: the table scrolls sideways, the month column stays.
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { GROUPS } from '@/budget/types'
import { prefs } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { monthLong, parseDate, thisMonth } from '@/budget/dates'
import { dateLocale } from '@/i18n'
import type { Parts, YearStats } from '@/budget/year'
import { partsTotal } from '@/budget/year'

defineProps<{ stats: YearStats }>()
const emit = defineEmits<{ openMonth: [string] }>()
const plain = (v: number) => formatMoney(v, prefs.currency, { short: true, symbol: false })
const money = (v: number) => formatMoney(v, prefs.currency, { short: true })
const now = thisMonth()
const monthName = (m: string) => parseDate(m + '-01').toLocaleDateString(dateLocale(), { month: 'long' })
const later = (p: Parts) => p.forecast + p.plan
/** Tooltip of an amount with a forecast: "Entered X · repeating Y · from plan Z". */
const cellTitle = (p: Parts) =>
  later(p)
    ? [
        t('year.cellEntered', { amount: money(p.done + p.open) }),
        p.forecast && t('year.cellRepeating', { amount: money(p.forecast) }),
        p.plan && t('year.cellPlan', { amount: money(p.plan) }),
      ].filter(Boolean).join(' · ')
    : undefined
const th = 'text-muted-foreground px-2 py-2 text-right text-xs font-medium whitespace-nowrap last:pr-3 sm:px-3'
// relative: the hidden screen-reader text in a cell stays inside the scrolling table (else it widened the page on phones)
const td = 'relative px-2 py-2 text-right whitespace-nowrap tabular-nums last:pr-3 sm:px-3'
// the month column stays when the table scrolls sideways; its own left padding covers the numbers passing under it
const sticky = 'bg-card sticky left-0 z-[1] pr-3 pl-3 text-left'
const thMonth = 'text-muted-foreground py-2 text-xs font-medium whitespace-nowrap'
const groups: Group[] = [...GROUPS]
</script>

<template>
  <section class="bg-card rounded-lg border p-3" :aria-labelledby="'year-table-title'">
    <h2 id="year-table-title" class="text-sm font-semibold">{{ t('year.tableTitle', { year: stats.year }) }}</h2>
    <p class="text-muted-foreground mt-0.5 text-xs">{{ t('year.tableNote') }}</p>
    <div class="-mx-3 mt-2 overflow-x-auto">
      <table class="w-full border-collapse text-sm">
        <thead>
          <tr class="border-b">
            <th scope="col" :class="[thMonth, sticky]">{{ t('year.month') }}</th>
            <th v-for="g in groups" :key="g" scope="col" :class="th">{{ t(`groups.${g}`) }}</th>
            <th scope="col" :class="th">{{ t('year.end') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in stats.months" :key="r.month" class="hover:bg-muted/50 group border-b last:border-b-0">
            <th scope="row" :class="[sticky, 'group-hover:bg-muted/50 py-1 font-normal']">
              <button
                type="button"
                class="hover:text-primary focus-visible:ring-ring/50 -mx-1 rounded-sm px-1 py-1 text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3"
                :class="r.month === now && 'font-semibold'"
                :aria-label="t('year.openMonth', { month: monthLong(r.month) })"
                @click="emit('openMonth', r.month)"
              >{{ monthName(r.month) }}</button>
              <span v-if="r.month === now" class="text-muted-foreground ml-1.5 text-xs">{{ t('year.now') }}</span>
            </th>
            <td v-for="g in groups" :key="g" :class="[td, later(r.groups[g]) && 'text-muted-foreground']" :title="cellTitle(r.groups[g])">
              <template v-if="partsTotal(r.groups[g])">{{ plain(partsTotal(r.groups[g])) }}</template>
              <span v-else class="text-muted-foreground">–</span>
              <span v-if="later(r.groups[g])" class="sr-only"> ({{ cellTitle(r.groups[g]) }})</span>
            </td>
            <td
              :class="[td, 'font-medium', r.end < 0 ? 'text-destructive' : r.endForecast ? 'text-muted-foreground' : '']"
              :title="r.endForecast ? t('year.endForecast', { forecast: money(r.endForecast) }) : undefined"
            >{{ plain(r.end) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-t-2">
            <th scope="row" :class="[sticky, 'py-2 font-semibold']">{{ t('year.yearRow') }}</th>
            <td v-for="g in groups" :key="g" :class="[td, 'font-semibold', later(stats.groups[g]) && 'text-muted-foreground']" :title="cellTitle(stats.groups[g])">
              {{ partsTotal(stats.groups[g]) ? plain(partsTotal(stats.groups[g])) : '–' }}
            </td>
            <td :class="[td, 'font-semibold', stats.end < 0 && 'text-destructive']" :title="t('year.endYear')">{{ plain(stats.end) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>
