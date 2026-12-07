<script setup lang="ts">
// The Year page (step 6a part 3; owner, 6-7 Dec 2026: an overview of the year first, then her picks 1 forecast from
// plans, 2 balance line, 3 insights, 7 tile details). Year navigation, tiles for the whole year with a details popover,
// a chart month by month with the balance line, insights, and a table of months. Same words and numbers as the Month
// page; the forecast (repeating items, rest of plans) is gray / striped.
import { computed, ref } from 'vue'
import type { Component } from 'vue'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  ArrowRightToLineIcon, ArrowUpRightIcon, CalendarCheckIcon, ChevronLeftIcon, ChevronRightIcon, CoinsIcon, CreditCardIcon,
  EyeIcon, HandCoinsIcon, MinusIcon, PiggyBankIcon, ReceiptIcon, RotateCwFadingClockIcon, TriangleAlertIcon, WalletIcon,
} from '@/components/icons'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { GROUPS } from '@/budget/types'
import { hasAnyItems, openDemo, prefs } from '@/budget/store'
import { currencySymbol, formatMoney } from '@/budget/money'
import { thisMonth } from '@/budget/dates'
import { partsLater, partsTotal, yearStats } from '@/budget/year'
import { groupFill, groupInk, stripes } from '@/month/planRows'
import YearChart from './YearChart.vue'
import YearInsights from './YearInsights.vue'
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
    return { group: g, p, done: p.done, open: partsLater(p), all: partsTotal(p) }
  }),
)
const pct = (v: number, all: number) => (all > 0 ? Math.max(0, Math.min(100, (v / all) * 100)) : 0)
const comeWord = (g: Group) => (g === 'income' ? t('year.stillToComeIncome') : g === 'savings' ? t('year.scheduled') : t('year.stillToCome'))
const kind = (g: Group) => (g === 'income' ? 'income' : g === 'savings' ? 'savings' : 'out')

// Details popover rows (idea 7): Done / Open / Forecast repeating / Forecast from plan, a line, Total; Savings + Withdrawn.
type Row = [string, number, ('total' | 'warn')?]
function details(g: Group): Row[] {
  const p = stats.value.groups[g]
  const rows: Row[] = [[t(`year.details.done.${kind(g)}`), p.done], [t(`year.details.open_.${kind(g)}`), p.open]]
  if (p.forecast) rows.push([t('year.details.repeating'), p.forecast])
  if (p.plan) rows.push([t('year.details.plan'), p.plan])
  rows.push([t('year.details.total'), partsTotal(p), 'total'])
  if (g === 'savings' && partsTotal(stats.value.withdrawals)) {
    rows.push([t('year.details.withdrawn'), partsTotal(stats.value.withdrawals), stats.value.everyday ? 'warn' : undefined])
  }
  return rows
}
// Balance popover: start, comes in (income + withdrawals), goes out (the rest), end; all with the forecast.
const cameIn = computed(() => partsTotal(stats.value.groups.income) + partsTotal(stats.value.withdrawals))
const wentOut = computed(() => stats.value.start + cameIn.value - stats.value.end)

// Popover: as on the Month page. Hover opens it on computers (leaving closes after 200 ms, inside it stays open);
// a click pins it; tap/Enter on phones and keyboards; Esc or a click outside closes it.
type TileKey = Group | 'balance'
const openTile = ref<TileKey | null>(null)
let byHover = false
let mouseClick = false
let pinned = false
let closeTimer: ReturnType<typeof setTimeout> | undefined
function hover(g: TileKey | null, e: PointerEvent) {
  if (e.pointerType !== 'mouse' || pinned) return
  clearTimeout(closeTimer)
  if (g === null) {
    closeTimer = setTimeout(() => {
      if (pinned) return
      byHover = false
      openTile.value = null
    }, 200)
    return
  }
  byHover = true
  openTile.value = g
}
function keepOpen(e: PointerEvent) {
  if (e.pointerType === 'mouse') clearTimeout(closeTimer)
}
function setOpen(g: TileKey, v: boolean) {
  if (!v && byHover && mouseClick && openTile.value === g) { pinned = true; return }
  pinned = v
  byHover = false
  openTile.value = v ? g : openTile.value === g ? null : openTile.value
}
function onPointerDown(e: PointerEvent) {
  mouseClick = e.pointerType === 'mouse'
  setTimeout(() => (mouseClick = false), 300)
}

const tileBox = 'bg-card hover:bg-accent/40 focus-visible:ring-ring/50 flex h-full w-full items-center justify-between gap-1.5 rounded-lg border px-3 py-2 text-left outline-none focus-visible:ring-3 sm:flex-col sm:items-stretch sm:justify-start sm:p-3'
const label = 'text-muted-foreground text-xs leading-3.5 font-semibold tracking-[0.02em] sm:text-[10px]'
const small = 'text-muted-foreground text-xs leading-3.5 font-semibold tabular-nums'
const popClass = 'w-64 gap-1.5 p-3'
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-3 px-4 pt-4 pb-8">
    <!-- year navigation: as the month row, one picker -->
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
      <section :aria-label="String(year)">
        <ul class="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <li>
            <Popover :open="openTile === 'balance'" @update:open="(v: boolean) => setOpen('balance', v)">
              <PopoverTrigger as-child>
                <button
                  type="button"
                  :class="[tileBox, 'flex-wrap gap-y-0 sm:flex-nowrap sm:gap-y-1.5']"
                  :aria-label="t('year.details.open', { group: t('year.balance') })"
                  @pointerenter="hover('balance', $event)"
                  @pointerleave="hover(null, $event)"
                  @pointerdown="onPointerDown"
                >
                  <span class="flex items-center gap-1.5 sm:w-full">
                    <WalletIcon class="text-quiet-icon size-4 shrink-0" aria-hidden="true" />
                    <!-- "Balance · end of year", like "Income · year" (owner, 7 Dec 2026) -->
                    <span :class="label">{{ t('year.balance') }}<span class="font-normal"> · {{ t('year.balanceWhen') }}</span></span>
                  </span>
                  <!-- big = expected at the end of the year (incl. the forecast); under it the start of the year -->
                  <span class="flex items-baseline gap-0.5 leading-6 font-bold tabular-nums sm:leading-8" :class="stats.end < 0 ? 'text-destructive' : 'text-figure'" :title="t('year.endOfYear')">
                    <span class="sr-only">{{ t('year.endOfYear') }}: </span>
                    <span class="text-lg sm:text-2xl lg:text-xl xl:text-2xl">{{ stats.end < 0 ? '−' : '' }}{{ parts(stats.end).num }}</span>
                    <span class="text-sm sm:text-lg lg:text-sm xl:text-lg">{{ parts(0).sym }}</span>
                  </span>
                  <span class="mt-auto flex basis-full items-center justify-end gap-1 sm:basis-auto sm:justify-start" :class="small" :title="t('year.startOfYear')">
                    <ArrowRightToLineIcon class="text-quiet-icon size-3 rotate-180" aria-hidden="true" />
                    <span class="sr-only">{{ t('year.startOfYear') }}: {{ money(stats.start) }}</span>
                    <span class="flex items-center" :class="stats.start < 0 && 'text-destructive'" aria-hidden="true">
                      <MinusIcon v-if="stats.start < 0" class="size-3" />
                      <span>{{ parts(stats.start).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                    </span>
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent :class="popClass" side="bottom" align="start" @open-auto-focus.prevent @close-auto-focus.prevent @pointerenter="keepOpen" @pointerleave="hover(null, $event)">
                <p class="text-xs font-medium">{{ t('year.balance') }} · {{ t('year.balanceWhen') }} {{ year }}</p>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs tabular-nums">
                  <dt class="text-muted-foreground">{{ t('year.details.start') }}</dt>
                  <dd class="text-right" :class="stats.start < 0 && 'text-destructive'">{{ money(stats.start) }}</dd>
                  <dt class="text-muted-foreground">{{ t('year.details.cameIn') }}</dt>
                  <dd class="text-right">+{{ money(cameIn) }}</dd>
                  <dt class="text-muted-foreground">{{ t('year.details.wentOut') }}</dt>
                  <dd class="text-right">−{{ money(wentOut) }}</dd>
                  <div class="col-span-2 my-0.5 border-t" aria-hidden="true" />
                  <dt class="font-medium">{{ t('year.details.end') }}</dt>
                  <dd class="text-right font-medium" :class="stats.end < 0 && 'text-destructive'">{{ money(stats.end) }}</dd>
                </dl>
                <p class="text-muted-foreground mt-1 text-[11px]">{{ t('year.details.forecastNote') }}</p>
              </PopoverContent>
            </Popover>
          </li>
          <li v-for="tile in tiles" :key="tile.group">
            <Popover :open="openTile === tile.group" @update:open="(v: boolean) => setOpen(tile.group, v)">
              <PopoverTrigger as-child>
                <button
                  type="button"
                  :class="tileBox"
                  :aria-label="t('year.details.open', { group: t(`groups.${tile.group}`) })"
                  @pointerenter="hover(tile.group, $event)"
                  @pointerleave="hover(null, $event)"
                  @pointerdown="onPointerDown"
                >
                  <span class="flex items-center gap-1.5 sm:w-full">
                    <component :is="icon[tile.group]" class="text-quiet-icon size-4 shrink-0" aria-hidden="true" />
                    <!-- "· year": these are totals for the whole year, not a month (owner, 7 Dec 2026) -->
                    <span :class="label">{{ t(`groups.${tile.group}`) }}<span class="font-normal"> · {{ t('year.inYear') }}</span></span>
                    <span v-if="tile.group === 'savings' && stats.everyday" class="text-warning flex" :title="t('year.details.everyday')">
                      <TriangleAlertIcon class="size-3.5" aria-hidden="true" />
                      <span class="sr-only">{{ t('year.details.everyday') }}</span>
                    </span>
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
                </button>
              </PopoverTrigger>
              <PopoverContent :class="popClass" side="bottom" align="start" @open-auto-focus.prevent @close-auto-focus.prevent @pointerenter="keepOpen" @pointerleave="hover(null, $event)">
                <p class="text-xs font-medium">{{ t(`groups.${tile.group}`) }} {{ year }}</p>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs tabular-nums">
                  <template v-for="[name, value, mark] in details(tile.group)" :key="name">
                    <div v-if="mark === 'total'" class="col-span-2 my-0.5 border-t" aria-hidden="true" />
                    <dt class="flex items-center gap-1" :class="mark === 'total' ? 'font-medium' : 'text-muted-foreground'">
                      {{ name }}<TriangleAlertIcon v-if="mark === 'warn'" class="text-warning size-3" aria-hidden="true" />
                    </dt>
                    <dd class="text-right" :class="mark === 'total' && 'font-medium'">{{ money(value) }}</dd>
                  </template>
                </dl>
                <p v-if="tile.group === 'savings' && stats.everyday" class="mt-1 flex items-start gap-1.5 border-t pt-2 text-xs">
                  <TriangleAlertIcon class="text-warning mt-px size-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ t('year.details.everyday') }}: {{ money(stats.everyday) }}</span>
                </p>
              </PopoverContent>
            </Popover>
          </li>
        </ul>
      </section>

      <!-- chart and insights side by side on computers (as v1), one under the other on phones -->
      <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <YearChart :stats="stats" @open-month="emit('openMonth', $event)" />
        <YearInsights :stats="stats" @open-month="emit('openMonth', $event)" />
      </div>
      <YearTable :stats="stats" @open-month="emit('openMonth', $event)" />
    </template>
  </div>
</template>
