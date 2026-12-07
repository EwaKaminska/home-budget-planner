<script setup lang="ts">
// Year chart (first version, inspired by v1's "Income and expenses by month"): two bars per month.
// Left: income. Right: money out, stacked Expenses, Bills, Debt, Savings deposits (the Structure donut's groups).
// Solid = done, striped = still to come (to pay, expected, scheduled, and the forecast from repeating items).
// Hover / tap: the month's numbers; a click opens the month.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { prefs } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { monthLong, parseDate, thisMonth } from '@/budget/dates'
import { dateLocale } from '@/i18n'
import type { MonthRow, YearStats } from '@/budget/year'
import { partsTotal } from '@/budget/year'
import { groupFill } from '@/month/planRows'

const props = defineProps<{ stats: YearStats }>()
const emit = defineEmits<{ openMonth: [string] }>()
const money = (v: number) => formatMoney(Math.round(v / 100) * 100, prefs.currency, { short: true })

const OUT: Group[] = ['expenses', 'bills', 'debt', 'savings']
const fill: Record<Group, string> = { income: 'fill-income', expenses: 'fill-expenses', bills: 'fill-bills', debt: 'fill-debt', savings: 'fill-savings' }

const box = ref<HTMLElement | null>(null)
const W = ref(640)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (W.value = Math.max(280, Math.round(e!.contentRect.width))))
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

const H = 200
const PAD = { l: 36, r: 4, t: 8, b: 22 }
const outOf = (r: MonthRow) => OUT.reduce((s, g) => s + partsTotal(r.groups[g]), 0)
const scale = computed(() => {
  const top = Math.max(1, ...props.stats.months.flatMap((r) => [partsTotal(r.groups.income), outOf(r)]))
  const rough = top / 4
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough)!
  const n = Math.ceil(top / step)
  return { max: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) }
})
const band = computed(() => (W.value - PAD.l - PAD.r) / 12)
const barW = computed(() => Math.max(4, Math.min(20, (band.value - 6) / 2)))
const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / scale.value.max)
const xOf = (i: number) => PAD.l + band.value * (i + 0.5)
const axis = (v: number) => {
  const n = v / 100
  if (n === 0) return '0'
  return scale.value.max / 100 >= 10000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n))
}

/** Rectangles of one bar: per group a solid part (done), then a striped part (still to come). */
interface Seg { y: number; h: number; cls: string; striped: boolean; group: Group }
function stack(r: MonthRow, groups: Group[]): Seg[] {
  const out: Seg[] = []
  let v = 0
  for (const g of groups) {
    const p = r.groups[g]
    for (const [amount, striped] of [[p.done, false], [p.open + p.forecast, true]] as const) {
      if (amount <= 0) continue
      out.push({ y: y(v + amount), h: y(v) - y(v + amount), cls: fill[g], striped, group: g })
      v += amount
    }
  }
  return out
}
const bars = computed(() =>
  props.stats.months.map((r, i) => ({
    row: r,
    x: xOf(i),
    inSegs: stack(r, ['income']),
    outSegs: stack(r, OUT),
  })),
)
const monthShort = (m: string) => parseDate(m + '-01').toLocaleDateString(dateLocale(), { month: 'short' })
const monthLetter = (m: string) => monthShort(m).slice(0, 1)
const now = thisMonth()

const hover = ref<number | null>(null)
const tip = computed(() => {
  if (hover.value === null) return null
  const r = props.stats.months[hover.value]!
  return {
    title: monthLong(r.month),
    rows: [
      ['income', partsTotal(r.groups.income)] as const,
      ...OUT.map((g) => [g, partsTotal(r.groups[g])] as const),
    ].filter(([, v]) => v > 0),
    end: r.end,
  }
})
const summary = computed(() => t('year.chartSummary', { year: props.stats.year }))
const label = (r: MonthRow) => t('year.chartTip', { month: monthLong(r.month), income: money(partsTotal(r.groups.income)), out: money(outOf(r)) })
</script>

<template>
  <section class="bg-card rounded-lg border p-3" :aria-label="t('year.chartTitle')">
    <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 class="text-sm font-semibold">{{ t('year.chartTitle') }}</h2>
      <!-- legend: 12 px, muted, as under the Month charts -->
      <ul class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <li class="flex items-center gap-1.5"><span class="bg-income size-2.5 rounded-sm" aria-hidden="true" />{{ t('year.chartIn') }}</li>
        <li class="flex items-center gap-1.5">
          <span class="flex overflow-hidden rounded-sm" aria-hidden="true">
            <span class="bg-expenses h-2.5 w-1" /><span class="bg-bills h-2.5 w-1" /><span class="bg-debt h-2.5 w-1" /><span class="bg-savings h-2.5 w-1" />
          </span>{{ t('year.chartOut') }}
        </li>
        <li class="flex items-center gap-1.5">
          <svg class="text-muted-foreground size-2.5 rounded-sm" viewBox="0 0 10 10" aria-hidden="true"><rect width="10" height="10" fill="url(#ys-legend)" /></svg>{{ t('year.chartForecast') }}
        </li>
      </ul>
    </div>
    <div ref="box" class="relative">
      <svg :width="W" :height="H" :viewBox="`0 0 ${W} ${H}`" class="block touch-manipulation overflow-visible select-none" role="group" :aria-label="summary" @pointerleave="hover = null">
        <defs>
          <!-- stripes for "still to come", one per group color -->
          <pattern v-for="g in ['income', ...OUT] as Group[]" :id="`ys-${g}`" :key="g" patternUnits="userSpaceOnUse" width="3.5" height="3.5" patternTransform="rotate(45)">
            <rect width="1.5" height="3.5" :class="fill[g]" />
          </pattern>
          <pattern id="ys-legend" patternUnits="userSpaceOnUse" width="3.5" height="3.5" patternTransform="rotate(45)">
            <rect width="1.5" height="3.5" fill="currentColor" />
          </pattern>
        </defs>
        <!-- grid -->
        <template v-for="tick in scale.ticks" :key="tick">
          <line :x1="PAD.l" :x2="W - PAD.r" :y1="y(tick)" :y2="y(tick)" class="stroke-border" stroke-width="1" />
          <text :x="PAD.l - 6" :y="y(tick) + 3.5" text-anchor="end" class="fill-muted-foreground text-[10px] tabular-nums">{{ axis(tick) }}</text>
        </template>
        <!-- bars -->
        <g v-for="(b, i) in bars" :key="b.row.month">
          <rect
            v-if="hover === i"
            :x="b.x - band / 2 + 1"
            :y="PAD.t"
            :width="band - 2"
            :height="H - PAD.t - PAD.b"
            class="fill-muted"
            rx="3"
          />
          <rect v-for="(s, k) in b.inSegs" :key="'i' + k" :x="b.x - barW - 1" :y="s.y" :width="barW" :height="Math.max(0, s.h)" :class="s.striped ? '' : s.cls" :fill="s.striped ? `url(#ys-${s.group})` : undefined" />
          <rect v-for="(s, k) in b.outSegs" :key="'o' + k" :x="b.x + 1" :y="s.y" :width="barW" :height="Math.max(0, s.h)" :class="s.striped ? '' : s.cls" :fill="s.striped ? `url(#ys-${s.group})` : undefined" />
          <text
            :x="b.x"
            :y="H - 6"
            text-anchor="middle"
            class="text-[10px]"
            :class="b.row.month === now ? 'fill-foreground font-semibold' : 'fill-muted-foreground'"
          >{{ band < 34 ? monthLetter(b.row.month) : monthShort(b.row.month) }}</text>
          <!-- hit area: hover shows the numbers, click opens the month -->
          <rect
            :x="b.x - band / 2"
            :y="0"
            :width="band"
            :height="H"
            fill="transparent"
            class="cursor-pointer outline-none"
            tabindex="0"
            role="button"
            :aria-label="label(b.row) + '. ' + t('year.openMonth', { month: monthLong(b.row.month) })"
            @pointerenter="hover = i"
            @pointerdown="hover = i"
            @focus="hover = i"
            @blur="hover = null"
            @click="emit('openMonth', b.row.month)"
            @keydown.enter="emit('openMonth', b.row.month)"
          />
        </g>
        <line :x1="PAD.l" :x2="W - PAD.r" :y1="y(0)" :y2="y(0)" class="stroke-muted-foreground" stroke-width="1" />
      </svg>
      <div
        v-if="tip && hover !== null"
        class="bg-popover text-popover-foreground ring-foreground/10 pointer-events-none absolute top-0 z-10 min-w-40 rounded-md px-2.5 py-2 text-xs shadow-md ring-1"
        :style="{ left: `${bars[hover]!.x}px`, transform: `translateX(${hover > 5 ? 'calc(-100% - 16px)' : '16px'})` }"
      >
        <p class="mb-1 font-medium">{{ tip.title }}</p>
        <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 tabular-nums">
          <template v-for="[g, v] in tip.rows" :key="g">
            <dt class="text-muted-foreground flex items-center gap-1.5"><span class="size-2 rounded-sm" :class="groupFill[g]" aria-hidden="true" />{{ t(`groups.${g}`) }}</dt>
            <dd class="text-right">{{ money(v) }}</dd>
          </template>
          <div class="col-span-2 my-0.5 border-t" aria-hidden="true" />
          <dt class="text-muted-foreground">{{ t('year.end') }}</dt>
          <dd class="text-right font-medium" :class="tip.end < 0 && 'text-destructive'">{{ money(tip.end) }}</dd>
        </dl>
      </div>
    </div>
  </section>
</template>
