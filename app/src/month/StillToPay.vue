<script setup lang="ts">
// "Still to pay" card under the chart (owner, 6 Dec 2026): simple, repeats nothing from the tiles.
// Big number = unpaid Expenses + Bills + Debt of this month. The list: "Overdue" (date passed; in the current month also
// unpaid items of earlier months, which are not added to the big number) and "Upcoming". Each row: date dd.mm (year only
// when it's another year; overdue dates red), title (wraps, never cut; click = open the item), amount, a check = Paid today.
import { computed, ref } from 'vue'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CircleIcon, InfoIcon, RotateCwFadingClockIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Item } from '@/budget/types'
import { prefs, stillToPay, toggleDone } from '@/budget/store'
import { currencySymbol, formatMoney } from '@/budget/money'
import { monthLong, monthOf, today } from '@/budget/dates'

const props = defineProps<{ month: string }>()
const emit = defineEmits<{ goTo: [month: string, itemId: string] }>()

const LIMIT = 5
const data = computed(() => stillToPay(props.month))
const expanded = ref(false)
const count = computed(() => data.value.overdue.length + data.value.upcoming.length)
// the first rows across both groups, overdue first
const shown = computed(() => {
  const max = expanded.value ? Infinity : LIMIT
  const overdue = data.value.overdue.slice(0, max)
  return { overdue, upcoming: data.value.upcoming.slice(0, Math.max(0, max - overdue.length)) }
})
const groups = computed(() =>
  [
    { key: 'overdue' as const, items: shown.value.overdue },
    { key: 'upcoming' as const, items: shown.value.upcoming },
  ].filter((g) => g.items.length),
)

const amount = (v: number) => formatMoney(v, prefs.currency, { symbol: false })
const sum = computed(() => formatMoney(data.value.sum, prefs.currency, { short: true, symbol: false }))
const sym = computed(() => currencySymbol(prefs.currency))
const symBefore = computed(() => prefs.currency === 'USD')
const thisYear = today().slice(0, 4)
const shortDate = (d: string) => {
  const [y, m, day] = d.split('-')
  return y === thisYear ? `${day}.${m}` : `${day}.${m}.${y!.slice(2)}`
}

function pay(item: Item) {
  const res = toggleDone(item.id)
  if (!res.done) return
  const text = t('toast.paid.out') + (res.movedTo ? ` (${t('toast.movedTo', { month: monthLong(res.movedTo) })})` : '')
  showToast(text, { label: t('toast.changeDate'), run: () => emit('goTo', monthOf(item.date), item.id) })
}
</script>

<template>
  <section class="bg-card rounded-lg border p-3" aria-labelledby="to-pay-title">
    <div class="flex items-center gap-1.5">
      <RotateCwFadingClockIcon class="text-quiet-icon size-4" aria-hidden="true" />
      <h2 id="to-pay-title" class="text-muted-foreground text-xs font-semibold tracking-[0.02em]">{{ t('toPay.title') }}</h2>
    </div>
    <div class="mt-1 flex items-center gap-1.5">
      <span class="text-figure flex items-baseline gap-0.5 leading-8 font-bold tabular-nums">
        <span v-if="symBefore" class="text-lg">{{ sym }}</span>
        <span class="text-2xl">{{ sum }}</span>
        <span v-if="!symBefore" class="text-lg">{{ sym }}</span>
      </span>
      <Tooltip v-if="data.hasEarlier" :delay-duration="200">
        <TooltipTrigger as-child>
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex size-6 items-center justify-center rounded-sm outline-none focus-visible:ring-3"
            :aria-label="t('toPay.sumNote')"
          >
            <InfoIcon class="size-4" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent class="max-w-64">{{ t('toPay.sumNote') }}</TooltipContent>
      </Tooltip>
    </div>

    <p v-if="!count" class="text-muted-foreground mt-2 text-sm">{{ t('toPay.none') }}</p>
    <div v-for="g in groups" :key="g.key" class="mt-3">
      <h3 class="text-xs font-semibold" :class="g.key === 'overdue' ? 'text-destructive' : 'text-muted-foreground'">{{ t(`toPay.${g.key}`) }}</h3>
      <ul class="divide-border/50 mt-1 flex flex-col divide-y">
        <li v-for="item in g.items" :key="item.id" class="grid grid-cols-[3rem_minmax(0,1fr)_auto_2rem] items-center gap-x-2 py-1 text-sm">
          <span class="text-xs tabular-nums" :class="g.key === 'overdue' ? 'text-destructive font-medium' : 'text-muted-foreground'">{{ shortDate(item.date) }}</span>
          <button
            type="button"
            class="hover:text-foreground focus-visible:ring-ring/50 min-w-0 rounded-sm text-left break-words outline-none hover:underline focus-visible:ring-3"
            :aria-label="t('toPay.open', { title: item.title })"
            @click="emit('goTo', monthOf(item.date), item.id)"
          >
            {{ item.title }}
          </button>
          <span class="text-right font-medium tabular-nums">{{ amount(item.amount) }}</span>
          <button
            type="button"
            class="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 inline-flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-3"
            :title="t('status.open.out')"
            :aria-label="t('status.markDone.out', { title: item.title })"
            @click="pay(item)"
          >
            <CircleIcon class="size-5" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </div>
    <button
      v-if="count > LIMIT"
      type="button"
      class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 mt-1 rounded-md px-2 py-1.5 text-xs outline-none focus-visible:ring-3"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? t('toPay.showLess') : t('toPay.showAll', { n: count }) }}
    </button>
  </section>
</template>
