<script setup lang="ts">
// The Year page, first version (step 6a part 3; owner, 6 Dec 2026: "an overview of the year first; a balance forecast
// and plan vs actual can come later as their own sections"). Year navigation, tiles for the whole year, a chart month by
// month and a table of months. Same words and numbers as the Month page; future repeats in gray (forecast).
import { computed } from 'vue'
import type { Component } from 'vue'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  ArrowRightToLineIcon, ArrowUpRightIcon, CalendarCheckIcon, ChevronLeftIcon, ChevronRightIcon, CoinsIcon, CreditCardIcon,
  EyeIcon, HandCoinsIcon, MinusIcon, PiggyBankIcon, ReceiptIcon, RotateCwFadingClockIcon, WalletIcon,
} from '@/components/icons'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { GROUPS } from '@/budget/types'
import { hasAnyItems, openDemo, prefs } from '@/budget/store'
import { currencySymbol, formatMoney } from '@/budget/money'
import { thisMonth } from '@/budget/dates'
import { partsTotal, yearStats } from '@/budget/year'
import { groupFill, groupInk, stripes } from '@/month/planRows'
import YearChart from './YearChart.vue'
import YearTable from './YearTable.vue'

/** The open month; the Year page shows its year and keeps the month when the year changes. */
const month = defineModel<string>('month', { required: true })
const emit = defineEmits<{ openMonth: [string] }>()

const year = computed(() => Number(month.value.slice(0, 4)))
const nowYear = Number(thisMonth().slice(0, 4))
const years = computed(() => {
  const from = Math.min(nowYear - 3, year.value)
  const to = Math.max(nowYear + 3, year.value)
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
})
const setYear = (y: number) => (month.value = y === nowYear ? thisMonth() : `${y}${month.value.slice(4)}`)

const stats = computed(() => yearStats(year.value))
const parts = (v: number) => ({ num: formatMoney(Math.abs(v), prefs.currency, { short: true, symbol: false }), sym: currencySymbol(prefs.currency) })
const money = (v: number) => formatMoney(v, prefs.currency, { short: true })

const icon: Record<Group, Component> = {
  income: CoinsIcon, expenses: CreditCardIcon, bills: ReceiptIcon, debt: HandCoinsIcon, savings: PiggyBankIcon,
}
// Group tiles as on the Month page: big = done so far (paid / received / deposited); the bar: done solid, still to come
// striped (to pay + expected + forecast); the quiet line: still to come. Savings: deposits, and withdrawn.
const tiles = computed(() =>
  GROUPS.map((g) => {
    const p = stats.value.groups[g]
    const all = partsTotal(p)
    return { group: g, done: p.done, open: p.open + p.forecast, all }
  }),
)
const pct = (v: number, all: number) => (all > 0 ? Math.max(0, Math.min(100, (v / all) * 100)) : 0)
const comeWord = (g: Group) => (g === 'income' ? t('year.stillToComeIncome') : g === 'savings' ? t('year.scheduled') : t('year.stillToCome'))

const tileBox = 'bg-card flex h-full w-full items-center justify-between gap-1.5 rounded-lg border px-3 py-2 text-left sm:flex-col sm:items-stretch sm:justify-start sm:p-3'
const label = 'text-muted-foreground text-xs leading-3.5 font-semibold tracking-[0.02em] sm:text-[10px]'
const small = 'text-muted-foreground text-xs leading-3.5 font-semibold tabular-nums'
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-3 px-4 pt-4 pb-8">
    <!-- year navigation: as the month row, one picker (owner may add more later) -->
    <nav class="flex items-center gap-1.5 sm:gap-2" :aria-label="String(year)">
      <label class="sr-only" for="pick-year-page">{{ t('year.picker') }}</label>
      <NativeSelect
        id="pick-year-page"
        :model-value="year"
        class="shrink-0 [&_select]:h-10 [&_select]:pr-9 [&_select]:text-lg [&_select]:font-semibold"
        @update:model-value="setYear(Number($event))"
      >
        <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
      </NativeSelect>
      <Button variant="outline" size="icon-lg" class="shrink-0" @click="setYear(year - 1)">
        <ChevronLeftIcon />
        <span class="sr-only">{{ t('year.prev') }}</span>
      </Button>
      <Button variant="outline" size="icon-lg" class="shrink-0" @click="setYear(year + 1)">
        <ChevronRightIcon />
        <span class="sr-only">{{ t('year.next') }}</span>
      </Button>
      <Tooltip v-if="year !== nowYear" :delay-duration="200">
        <TooltipTrigger as-child>
          <Button variant="outline" size="icon-lg" class="shrink-0" @click="setYear(nowYear)">
            <CalendarCheckIcon />
            <span class="sr-only">{{ t('year.goToNow') }}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{{ t('year.goToNow') }}</TooltipContent>
      </Tooltip>
    </nav>

    <section v-if="!stats.hasData" class="bg-card rounded-lg border px-4 py-8 text-center">
      <h2 class="text-lg font-semibold">{{ t('year.empty.title', { year }) }}</h2>
      <p class="text-muted-foreground mx-auto mt-1 max-w-md text-sm">{{ t('year.empty.text') }}</p>
      <div class="mt-4 flex flex-wrap justify-center gap-2">
        <Button @click="emit('openMonth', year === nowYear ? thisMonth() : `${year}-01`)">{{ t('year.empty.toMonth') }}</Button>
        <Button v-if="!hasAnyItems" variant="outline" @click="openDemo"><EyeIcon data-icon="inline-start" />{{ t('year.empty.example') }}</Button>
      </div>
    </section>

    <template v-else>
      <!-- tiles: the same look as on the Month page, without popovers (first version) -->
      <section :aria-label="String(year)">
        <ul class="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <li>
            <div :class="[tileBox, 'flex-wrap gap-y-0 sm:flex-nowrap sm:gap-y-1.5']">
              <span class="flex items-center gap-1.5 sm:w-full">
                <WalletIcon class="text-quiet-icon size-4 shrink-0" aria-hidden="true" />
                <span :class="label">{{ t('year.balance') }}</span>
              </span>
              <!-- big = expected at the end of the year (incl. the forecast); under it the start of the year -->
              <span class="flex items-baseline gap-0.5 leading-6 font-bold tabular-nums sm:leading-8" :class="stats.end < 0 ? 'text-destructive' : 'text-figure'" :title="t('year.endOfYear')">
                <span class="sr-only">{{ t('year.endOfYear') }}: </span>
                <span class="text-lg sm:text-2xl">{{ stats.end < 0 ? '−' : '' }}{{ parts(stats.end).num }}</span>
                <span class="text-sm sm:text-lg">{{ parts(0).sym }}</span>
              </span>
              <span class="mt-auto flex basis-full items-center justify-end gap-1 sm:basis-auto sm:justify-start" :class="small" :title="t('year.startOfYear')">
                <ArrowRightToLineIcon class="text-quiet-icon size-3 rotate-180" aria-hidden="true" />
                <span class="sr-only">{{ t('year.startOfYear') }}: {{ money(stats.start) }}</span>
                <span class="flex items-center" :class="stats.start < 0 && 'text-destructive'" aria-hidden="true">
                  <MinusIcon v-if="stats.start < 0" class="size-3" />
                  <span>{{ parts(stats.start).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                </span>
              </span>
            </div>
          </li>
          <li v-for="tile in tiles" :key="tile.group">
            <div :class="tileBox" :aria-label="t('year.tileDetails', { group: t(`groups.${tile.group}`), done: money(tile.done), open: money(tile.open) })" role="group">
              <span class="flex items-center gap-1.5 sm:w-full">
                <component :is="icon[tile.group]" class="text-quiet-icon size-4 shrink-0" aria-hidden="true" />
                <span :class="label">{{ t(`groups.${tile.group}`) }}</span>
              </span>
              <span class="flex flex-col gap-0.5 sm:w-full" aria-hidden="true">
                <span class="text-figure flex items-baseline gap-0.5 leading-6 font-bold tabular-nums sm:leading-8">
                  <span class="text-base sm:text-xl">{{ parts(tile.done).num }}</span>
                  <span class="text-sm">{{ parts(0).sym }}</span>
                </span>
                <span class="bg-remaining hidden h-1 w-full overflow-hidden rounded-full sm:flex">
                  <span class="h-full" :class="groupFill[tile.group]" :style="{ width: pct(tile.done, tile.all) + '%' }" />
                  <span class="h-full" :class="groupInk[tile.group]" :style="{ width: pct(tile.open, tile.all) + '%', ...stripes }" />
                </span>
              </span>
              <span class="mt-auto hidden w-full items-center gap-3 pt-2 sm:flex" :class="small" aria-hidden="true">
                <span v-if="tile.open" class="flex items-center gap-1" :title="comeWord(tile.group)">
                  <RotateCwFadingClockIcon class="text-quiet-icon size-3" />
                  <span>{{ parts(tile.open).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                </span>
                <span v-if="tile.group === 'savings' && partsTotal(stats.withdrawals)" class="flex items-center gap-1" :title="t('year.withdrawn')">
                  <ArrowUpRightIcon class="text-quiet-icon size-3" />
                  <span>{{ parts(partsTotal(stats.withdrawals)).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                </span>
              </span>
            </div>
          </li>
        </ul>
      </section>

      <YearChart :stats="stats" @open-month="emit('openMonth', $event)" />
      <YearTable :stats="stats" @open-month="emit('openMonth', $event)" />
    </template>
  </div>
</template>
