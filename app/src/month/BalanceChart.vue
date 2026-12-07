<script setup lang="ts">
// "Balance" (owner, 6 Dec 2026; stays): money on the account day by day. Solid up to today (done items only, so today's
// point = Balance now in the tile), dashed after it (forecast: still-open items on their dates; overdue ones count today),
// so the last point = Forecast end of month. Past months: all solid; future months: all dashed.
// One series: no legend; the scale starts at 0; start, today and end values under the chart; a red 0 line when the
// balance goes below zero.
// Hover / touch: a crosshair with the day and amount.
import { computed, ref } from 'vue'
import { t } from '@/i18n'
import { budget, isDone, itemsIn, openingOf, prefs, totals } from '@/budget/store'
import { isInflow } from '@/budget/types'
import { formatMoney } from '@/budget/money'
import { dateShort, daysInMonth, monthOf, parseDate, thisMonth, today } from '@/budget/dates'

const props = defineProps<{ month: string }>()
const money = (v: number) => formatMoney(Math.round(v / 100) * 100, prefs.currency, { short: true })

const days = computed(() => daysInMonth(props.month))
/** Last day that is "past": today in the current month, the last day in a past month, 0 in a future month. */
const pivot = computed(() => {
  const now = thisMonth()
  if (props.month < now) return days.value
  if (props.month > now) return 0
  return parseDate(today()).getDate()
})
const series = computed(() => {
  void budget.value // recompute on any change
  const start = openingOf(props.month).value
  const n = days.value
  const doneBy = new Array(n + 1).fill(0) // signed amounts per day
  const openBy = new Array(n + 1).fill(0)
  for (const i of itemsIn(props.month)) {
    const day = parseDate(i.date).getDate()
    const signed = isInflow(i) ? i.amount : -i.amount
    if (isDone(i)) doneBy[day] += signed
    else openBy[Math.max(day, pivot.value)] += signed // overdue: expected today
  }
  // value at the end of each day; index 0 = start of the month
  const actual: number[] = [start]
  for (let d = 1; d <= pivot.value; d++) actual.push(actual[d - 1]! + doneBy[d])
  const forecast: number[] = []
  let v = actual[pivot.value]!
  for (let d = pivot.value; d <= n; d++) {
    if (d > pivot.value) v += doneBy[d]
    v += openBy[d]
    forecast[d] = v
  }
  return { actual, forecast }
})
const valueAt = (d: number) => (d <= pivot.value ? series.value.actual[d]! : series.value.forecast[d]!)
const endValue = computed(() => totals(props.month).forecast)

// geometry
const W = 340
const H = 150
const PAD = { l: 4, r: 4, t: 10, b: 22 }
const range = computed(() => {
  const all = [...series.value.actual, ...series.value.forecast.filter((x) => x !== undefined)]
  const lo = Math.min(0, ...all) // the scale starts at 0, so drops don't look bigger than they are
  let hi = Math.max(0, ...all)
  if (hi === lo) hi = lo + 100
  return { lo, hi }
})
const x = (d: number) => PAD.l + (d / days.value) * (W - PAD.l - PAD.r)
const y = (v: number) => PAD.t + (1 - (v - range.value.lo) / (range.value.hi - range.value.lo)) * (H - PAD.t - PAD.b)
const path = (pts: [number, number][]) => pts.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join('')
// steps: the balance changes at the end of a day and stays until the next change
const stepPts = (from: number, to: number) => {
  const pts: [number, number][] = []
  for (let d = from; d <= to; d++) {
    if (d > from) pts.push([d, valueAt(d - 1)])
    pts.push([d, valueAt(d)])
  }
  return pts
}
const solid = computed(() => (pivot.value > 0 ? path(stepPts(0, pivot.value)) : ''))
// A past month with items still unpaid: the solid line ends at what was paid; a short dashed step on the last day
// reaches the Forecast end of month (as in the tile), so the line always ends at the end dot.
const dashed = computed(() => {
  if (pivot.value < days.value) return path(stepPts(pivot.value, days.value))
  const last = valueAt(days.value)
  return last !== endValue.value ? path([[days.value, last], [days.value, endValue.value]]) : ''
})
const zeroY = computed(() => (range.value.lo < 0 ? y(0) : null)) // when all is above 0, 0 is the base line
const ticks = computed(() => [1, 15, days.value])

const hover = ref<number | null>(null)
function onMove(e: PointerEvent) {
  const box = (e.currentTarget as SVGElement).getBoundingClientRect()
  const px = ((e.clientX - box.left) / box.width) * W
  hover.value = Math.max(1, Math.min(days.value, Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * days.value)))
}
const hoverDate = (d: number) => dateShort(`${props.month}-${String(d).padStart(2, '0')}`)
const summary = computed(() =>
  t('chart.balanceSummary', { start: money(valueAt(0)), now: money(valueAt(pivot.value)), end: money(endValue.value) }),
)
const isCurrent = computed(() => props.month === monthOf(today()))
</script>

<template>
  <div class="relative">
    <svg
      :viewBox="`0 0 ${W} ${H}`"
      class="block w-full touch-none overflow-visible select-none"
      role="img"
      :aria-label="summary"
      @pointermove="onMove"
      @pointerdown="onMove"
      @pointerleave="hover = null"
    >
      <!-- 0 line, only when the balance goes below zero -->
      <template v-if="zeroY !== null">
        <line :x1="PAD.l" :x2="W - PAD.r" :y1="zeroY!" :y2="zeroY!" class="stroke-destructive" stroke-width="1" stroke-dasharray="2 3" />
        <text :x="W - PAD.r" :y="zeroY - 4" text-anchor="end" class="fill-destructive text-[10px]">0</text>
      </template>
      <!-- base line and day ticks -->
      <line :x1="PAD.l" :x2="W - PAD.r" :y1="H - PAD.b" :y2="H - PAD.b" class="stroke-border" stroke-width="1" />
      <text v-for="d in ticks" :key="d" :x="x(d)" :y="H - 6" :text-anchor="d === 1 ? 'start' : d === days ? 'end' : 'middle'" class="fill-muted-foreground text-[10px] tabular-nums">{{ d }}</text>
      <!-- today -->
      <template v-if="isCurrent">
        <line :x1="x(pivot)" :x2="x(pivot)" :y1="PAD.t - 4" :y2="H - PAD.b" class="stroke-border" stroke-width="1" />
      </template>
      <path v-if="solid" :d="solid" fill="none" class="stroke-primary" stroke-width="2" stroke-linejoin="round" />
      <path v-if="dashed" :d="dashed" fill="none" class="stroke-primary" stroke-width="2" stroke-dasharray="4 3" stroke-linejoin="round" />
      <!-- today: filled dot; end of month: open dot -->
      <circle v-if="isCurrent" :cx="x(pivot)" :cy="y(valueAt(pivot))" r="4" class="fill-primary stroke-card" stroke-width="2" />
      <circle :cx="x(days)" :cy="y(endValue)" r="4" class="fill-card stroke-primary" stroke-width="2" />
      <!-- hover crosshair -->
      <template v-if="hover !== null">
        <line :x1="x(hover)" :x2="x(hover)" :y1="PAD.t - 4" :y2="H - PAD.b" class="stroke-muted-foreground" stroke-width="1" />
        <circle :cx="x(hover)" :cy="y(valueAt(hover))" r="4" class="fill-primary stroke-card" stroke-width="2" />
      </template>
    </svg>
    <div v-if="hover !== null" class="bg-popover text-popover-foreground ring-foreground/10 pointer-events-none absolute top-0 rounded-md whitespace-nowrap px-2 py-1 text-xs shadow-md ring-1" :style="{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > days / 2 ? '-105%' : '5%'})` }">
      <span class="text-muted-foreground">{{ hoverDate(hover) }}{{ hover > pivot ? ` · ${t('chart.forecastShort')}` : '' }}</span>
      <span class="ml-1.5 font-semibold tabular-nums" :class="valueAt(hover) < 0 && 'text-destructive'">{{ money(valueAt(hover)) }}</span>
    </div>
    <div class="mt-2 flex items-baseline justify-between gap-2 text-xs">
      <span class="text-muted-foreground">{{ t('chart.startLabel') }} <span class="text-foreground font-medium tabular-nums">{{ money(valueAt(0)) }}</span></span>
      <span v-if="isCurrent" class="text-muted-foreground">{{ t('chart.today') }} <span class="font-semibold tabular-nums" :class="valueAt(pivot) < 0 ? 'text-destructive' : 'text-foreground'">{{ money(valueAt(pivot)) }}</span></span>
      <span class="text-muted-foreground">{{ t('chart.endLabel') }} <span class="font-semibold tabular-nums" :class="endValue < 0 ? 'text-destructive' : 'text-foreground'">{{ money(endValue) }}</span></span>
    </div>
  </div>
</template>
