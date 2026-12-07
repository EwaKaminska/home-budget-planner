<script setup lang="ts">
// Summary tiles, built from the owner's Figma design (6 Dec 2026), with the app's palette and roles.
// Balance: Paid/Received only, big; under it the forecast for the end of the month with a + / − sign icon.
// Group tiles: icon + name, the plan top right (target icon), the big number = Paid / Received, a bar, one quiet line under it.
//   Plan: the group's own plan, else the sum of its category plans; with no plan at all it is Paid + To pay
//   (so the bar still shows what is done and what is still to come). Debt shows no plan label unless one is set.
//   Bar: solid = done, faded = still to come, gray = rest of the plan.
//   Line under it: over plan → calendar-clock + "−X"; else still to pay / expected → clock + X.
//   Income also shows money taken from savings (piggy bank). Savings: deposited (arrow in) and withdrawn (arrow out).
// Every group tile opens a details popover (hover on computers, tap/Enter on phones and keyboards).
import { computed, nextTick, ref } from 'vue'
import type { Component } from 'vue'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  ArrowRightToLineIcon,
  ArrowUpRightIcon,
  CalendarClockIcon,
  CoinsIcon,
  CreditCardIcon,
  HandCoinsIcon,
  MinusIcon,
  PiggyBankIcon,
  ReceiptIcon,
  RotateCwFadingClockIcon,
  TargetIcon,
  TriangleAlertIcon,
  WalletIcon,
} from '@/components/icons'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { GROUPS } from '@/budget/types'
import { groupPlan, openingOf, prefs, setOpening, totals } from '@/budget/store'
import { monthLong } from '@/budget/dates'
import AmountInput from '@/components/AmountInput.vue'
import { currencySymbol, formatMoney } from '@/budget/money'

const props = defineProps<{ month: string }>()
const tot = computed(() => totals(props.month))
const money = (v: number) => formatMoney(v, prefs.currency, { short: true })
/** Number and currency apart, so the currency can be smaller (as in the design). USD puts "$" first. */
const parts = (v: number) => ({
  num: formatMoney(v, prefs.currency, { short: true, symbol: false }),
  sym: currencySymbol(prefs.currency),
  before: prefs.currency === 'USD',
})

// done = the big number (paid / received / deposited); all = Total (paid + to pay). Savings: deposits only; a withdrawal
// shows as a small note. Savings have no status: a deposit counts on its date.
interface Tile { group: Group; done: number; all: number; plan?: number; auto: boolean }
const tiles = computed<Tile[]>(() => {
  const { done } = tot.value
  return GROUPS.map((g) => {
    const own = groupPlan(props.month, g).value
    // Income = earnings only, as in the Income list; a withdrawal shows in Savings, and Balance counts it as money in
    // (owner, 6 Dec 2026). Savings: deposits are the big number.
    const d = g === 'savings' ? done.deposits : done[g]
    const a = g === 'savings' ? tot.value.deposits : tot.value[g]
    // The bar shows only what is paid (owner, 6 Dec 2026). Its end is the plan; items still to pay are part of that plan,
    // not added to it. No plan set → the end is the Total of the entered items, so e.g. debts due this month still show
    // progress. `auto` = that made-up plan, never shown as a plan.
    const plan = own || (a > 0 ? a : undefined)
    return { group: g, done: d, all: a, plan, auto: !own }
  })
})
const isIncome = (tile: Tile) => tile.group === 'income'
const isSavings = (tile: Tile) => tile.group === 'savings'
const pending = (tile: Tile) => Math.max(0, tile.all - tile.done)
// A plan made up from the items (none set) would repeat "to pay", so only a plan the person set is shown (owner, 6 Dec 2026)
const showPlanLabel = (tile: Tile) => !!tile.plan && !tile.auto
// Spending groups: over plan when Paid + To pay is more than a plan the person set.
const overBy = (tile: Tile) => (!tile.auto && !isIncome(tile) && !isSavings(tile) && tile.all > tile.plan! ? tile.all - tile.plan! : 0)
const share = (v: number, plan: number) => Math.max(0, Math.min(100, (v / plan) * 100))
const donePct = (tile: Tile) => (tile.plan ? share(tile.done, tile.plan) : 0)

// total = a line above and medium weight: the same number as the Total column in the Plan table and the section header
type Mark = 'bad' | 'warn' | 'total'
function details(tile: Tile): [string, number, Mark?][] {
  const d = tot.value.done
  if (isSavings(tile)) {
    const rows: [string, number, Mark?][] = [
      [t('month.deposits'), d.deposits],
      [t('month.details.scheduled'), pending(tile)],
      [t('month.details.total'), tile.all, 'total'],
    ]
    // the plan is about deposits: what is left to save = plan − deposited − scheduled
    if (!tile.auto && tile.plan) rows.push([t('month.details.plan'), tile.plan], [t('month.leftToSave'), Math.max(0, tile.plan - tile.all)])
    // a withdrawal is apart from the deposits and the plan
    if (d.withdrawals) rows.push([t('month.withdrawals'), d.withdrawals, d.everyday ? 'warn' : undefined])
    return rows
  }
  if (isIncome(tile)) {
    const rows: [string, number, Mark?][] = [
      [t('month.details.received'), d.income],
      [t('month.details.toReceive'), pending(tile)],
      [t('month.details.total'), tile.all, 'total'],
    ]
    if (!tile.auto && tile.plan) rows.push([t('month.details.plan'), tile.plan])
    return rows
  }
  const rows: [string, number, Mark?][] = [
    [t('month.details.paid'), tile.done],
    [t('month.details.toPay'), pending(tile)],
    [t('month.details.total'), tile.all, 'total'],
  ]
  if (!tile.auto && tile.plan) {
    rows.push([t('month.details.plan'), tile.plan])
    if (overBy(tile)) rows.push([t('month.details.over'), overBy(tile), 'bad'])
    else if (!isIncome(tile)) rows.push([t('month.details.left'), tile.plan - tile.all])
  }
  return rows
}

// Popover: hover opens it on computers, tap/Enter on phones and keyboards.
// A click pins it, so the mouse can move into it (e.g. to correct the start of the month); Esc or a click outside closes it.
type TileKey = Group | 'balance'
const openTile = ref<TileKey | null>(null)
let byHover = false
let mouseClick = false
let pinned = false
// Leaving the tile closes it after a short pause, so the mouse can move into the popover; inside, it stays open.
let closeTimer: ReturnType<typeof setTimeout> | undefined
function hover(g: TileKey | null, e: PointerEvent) {
  if (e.pointerType !== 'mouse' || pinned) return
  clearTimeout(closeTimer)
  if (g === null) {
    closeTimer = setTimeout(() => {
      if (pinned || editingStart.value) return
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
  if (!v && byHover && mouseClick && openTile.value === g) { pinned = true; return } // a click on a tile opened by hovering pins it
  pinned = v
  byHover = false
  if (!v) editingStart.value = false
  openTile.value = v ? g : openTile.value === g ? null : openTile.value
}
function onPointerDown(e: PointerEvent) {
  mouseClick = e.pointerType === 'mouse'
  setTimeout(() => (mouseClick = false), 300)
}

// Balance: start of the month (carried over; can be corrected to match the bank)
const start = computed(() => openingOf(props.month))
const cameIn = computed(() => tot.value.done.income + tot.value.done.withdrawals) // earnings + money from savings
const wentOut = computed(() => tot.value.opening + cameIn.value - tot.value.balanceNow)
const editingStart = ref(false)
function startEditStart() {
  editingStart.value = true
  nextTick(() => (document.getElementById('start-amount') as HTMLInputElement | null)?.focus())
}
function onStartChange(v: { amount: number | null; valid: boolean }) {
  if (!v.valid || !editingStart.value) return
  if (v.amount !== null && v.amount !== start.value.value) setOpening(props.month, v.amount)
  editingStart.value = false
}
function onStartKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); editingStart.value = false }
  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
}

const bar: Record<Group, string> = { income: 'bg-income', expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' }
const icon: Record<Group, Component> = {
  income: CoinsIcon, expenses: CreditCardIcon, bills: ReceiptIcon, debt: HandCoinsIcon, savings: PiggyBankIcon,
}
// Phones: compact rows one under another (name + one amount; no plan, bar or bottom line), owner 6 Dec 2026.
const tileBox = 'bg-card flex h-full w-full items-center justify-between gap-1.5 rounded-lg border px-3 py-2 text-left sm:flex-col sm:items-stretch sm:justify-start sm:p-3'
const label = 'text-muted-foreground text-xs leading-3.5 font-semibold tracking-[0.02em] sm:text-[10px]'
const small = 'text-muted-foreground text-xs leading-3.5 font-semibold tabular-nums'
</script>

<template>
  <section :aria-label="t('month.tiles')">
    <ul class="flex flex-col gap-1.5 sm:grid sm:grid-cols-3 sm:gap-2 lg:grid-cols-6">
      <!-- Balance -->
      <li data-tour="tile-balance">
        <Popover :open="openTile === 'balance'" @update:open="(v: boolean) => setOpen('balance', v)">
          <PopoverTrigger as-child>
            <button
              type="button"
              :class="[tileBox, 'hover:bg-accent/40 focus-visible:ring-ring/50 outline-none focus-visible:ring-3', 'flex-wrap gap-y-0 sm:flex-nowrap sm:gap-y-1.5']"
              :aria-label="t('month.details.open', { group: t('month.balance') })"
              @pointerenter="hover('balance', $event)"
              @pointerleave="hover(null, $event)"
              @pointerdown="onPointerDown"
            >
          <span class="flex items-center gap-1.5">
            <WalletIcon class="text-quiet-icon size-4" aria-hidden="true" />
            <span :class="label">{{ t('month.balance') }}</span>
          </span>
          <span class="flex items-baseline gap-0.5 leading-6 font-bold tabular-nums sm:leading-8" :class="tot.balanceNow < 0 ? 'text-destructive' : 'text-figure'">
            <span class="sr-only">{{ t('month.balanceNow') }}: </span>
            <span v-if="parts(tot.balanceNow).before" class="text-sm sm:text-lg">{{ parts(tot.balanceNow).sym }}</span>
            <span class="text-lg sm:text-2xl">{{ tot.balanceNow < 0 ? '−' : '' }}{{ parts(Math.abs(tot.balanceNow)).num }}</span>
            <span v-if="!parts(tot.balanceNow).before" class="text-sm sm:text-lg">{{ parts(tot.balanceNow).sym }}</span>
          </span>
          <!-- the forecast shows on phones too: the most important tile (owner, 6 Dec 2026); there it sits under the amount, on the right -->
          <span class="mt-auto flex basis-full items-center justify-end gap-1 sm:basis-auto sm:justify-start" :class="small" :title="t('month.forecast')">
            <!-- forecast end of month: "→|" = at the end; no plus; when money will run out, a red minus and red amount (owner, 6 Dec 2026) -->
            <ArrowRightToLineIcon class="text-quiet-icon size-3" aria-hidden="true" />
            <span class="sr-only">{{ t('month.forecast') }}: {{ money(tot.forecast) }}</span>
            <span class="flex items-center" :class="tot.forecast < 0 && 'text-destructive'" aria-hidden="true">
              <MinusIcon v-if="tot.forecast < 0" class="size-3" />
              <span>{{ parts(Math.abs(tot.forecast)).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
            </span>
          </span>
        </button>
          </PopoverTrigger>
          <!-- Balance popover: start of month (carried over, can be corrected), what came in and went out, now, end of month -->
          <PopoverContent class="w-64 gap-1.5 p-3" side="bottom" align="start" @open-auto-focus.prevent @close-auto-focus.prevent @pointerenter="keepOpen" @pointerleave="hover(null, $event)">
            <p class="text-xs font-medium">{{ t('month.balance') }}</p>
            <dl class="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 text-xs tabular-nums">
              <dt class="text-muted-foreground">{{ t('month.start') }}</dt>
              <dd class="text-right">
                <span v-if="editingStart" class="inline-block w-28" @keydown="onStartKey">
                  <AmountInput id="start-amount" :amount="start.value" :label="t('month.editStart', { month: monthLong(month) })" class="h-7 px-1.5 text-right" @change="onStartChange" />
                </span>
                <button
                  v-else
                  type="button"
                  class="hover:bg-muted focus-visible:ring-ring/50 rounded-sm px-1 tabular-nums underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-3"
                  :aria-label="t('month.editStart', { month: monthLong(month) })"
                  @click="startEditStart"
                >
                  {{ money(start.value) }}
                </button>
              </dd>
              <dd class="text-muted-foreground col-span-2 -mt-0.5 mb-1 text-[11px]">
                <template v-if="start.own">
                  {{ t('month.startCorrected') }} ·
                  <button
                    type="button"
                    class="text-primary underline-offset-4 hover:underline"
                    :title="t('month.useCarried', { amount: money(start.carried) })"
                    :aria-label="t('month.useCarried', { amount: money(start.carried) })"
                    @click="setOpening(month, undefined)"
                  >{{ t('month.reset') }}</button>
                </template>
                <template v-else>{{ t('month.startCarried') }}</template>
              </dd>
              <!-- Came in, split the same way: from earnings / from savings (owner, 6 Dec 2026) -->
              <dt class="text-muted-foreground">{{ t('month.cameIn') }}</dt>
              <dd class="text-right">+{{ money(cameIn) }}</dd>
              <dt class="text-muted-foreground pl-3 text-[11px]">{{ t('month.fromEarnings') }}</dt>
              <dd class="text-muted-foreground text-right text-[11px]">{{ money(tot.done.income) }}</dd>
              <dt class="text-muted-foreground flex items-center gap-1 pl-3 text-[11px]">
                {{ t('month.fromSavingsLine') }}<TriangleAlertIcon v-if="tot.done.everyday" class="text-warning size-3" :aria-label="t('month.everydayWarning')" />
              </dt>
              <dd class="text-muted-foreground text-right text-[11px]">{{ money(tot.done.withdrawals) }}</dd>
              <dt class="text-muted-foreground">{{ t('month.wentOut') }}</dt>
              <dd class="text-right">−{{ money(wentOut) }}</dd>
              <div class="col-span-2 my-0.5 border-t" aria-hidden="true" />
              <dt class="font-medium">{{ t('month.balanceNow') }}</dt>
              <dd class="text-right font-medium" :class="tot.balanceNow < 0 && 'text-destructive'">{{ money(tot.balanceNow) }}</dd>
              <dt class="text-muted-foreground">{{ t('month.forecast') }}</dt>
              <dd class="text-right" :class="tot.forecast < 0 && 'text-destructive'">{{ money(tot.forecast) }}</dd>
            </dl>
          </PopoverContent>
        </Popover>
      </li>

      <li v-for="tile in tiles" :key="tile.group" :data-tour="`tile-${tile.group}`">
        <Popover :open="openTile === tile.group" @update:open="(v: boolean) => setOpen(tile.group, v)">
          <PopoverTrigger as-child>
            <button
              type="button"
              :class="[tileBox, 'hover:bg-accent/40 focus-visible:ring-ring/50 outline-none focus-visible:ring-3']"
              :aria-label="t('month.details.open', { group: t(`groups.${tile.group}`) })"
              @pointerenter="hover(tile.group, $event)"
              @pointerleave="hover(null, $event)"
              @pointerdown="onPointerDown"
            >
              <!-- title row: icon, name, plan on the right -->
              <span class="flex items-center gap-1.5 sm:w-full">
                <component :is="icon[tile.group]" class="text-quiet-icon size-4 shrink-0" aria-hidden="true" />
                <span :class="label">{{ t(`groups.${tile.group}`) }}</span>
                <!-- level 2: a calm warning icon when savings went to everyday spending (details in the popover) -->
                <span v-if="isSavings(tile) && tot.done.everyday" class="text-warning flex" :title="t('month.everydayWarning')">
                  <TriangleAlertIcon class="size-3.5" aria-hidden="true" />
                  <span class="sr-only">{{ t('month.everydayWarning') }}</span>
                </span>
                <span
                  v-if="showPlanLabel(tile)"
                  class="text-muted-foreground ml-auto hidden items-center gap-0.5 text-[10px] leading-3 sm:flex font-semibold tabular-nums"
                  :title="t('month.details.plan')"
                >
                  <TargetIcon class="text-quiet-icon size-2" aria-hidden="true" />
                  <span class="sr-only">{{ t('month.details.plan') }}: </span>
                  <span>{{ parts(tile.plan!).num }}&nbsp;<span class="text-[8px]">{{ parts(0).sym }}</span></span>
                </span>
              </span>

              <!-- big number and bar -->
              <span class="flex flex-col gap-0.5 sm:w-full">
                <span class="flex items-baseline gap-0.5 leading-6 font-bold tabular-nums sm:leading-8" :class="tile.done < 0 ? 'text-destructive' : 'text-figure'">
                  <span class="text-base sm:text-xl">{{ tile.done < 0 ? '−' : '' }}{{ parts(Math.abs(tile.done)).num }}</span>
                  <span class="text-sm">{{ parts(0).sym }}</span>
                </span>
                <span class="bg-remaining hidden h-1 w-full overflow-hidden rounded-full sm:flex" aria-hidden="true">
                  <span class="h-full" :class="bar[tile.group]" :style="{ width: donePct(tile) + '%' }" />
                </span>
              </span>

              <!-- one quiet line -->
              <span class="mt-auto hidden w-full items-center gap-3 pt-2 sm:flex" :class="small">
                <template v-if="isSavings(tile)">
                  <!-- the deposits are the big number; here the scheduled deposits and the withdrawal (owner, 6 Dec 2026) -->
                  <span v-if="pending(tile)" class="flex items-center gap-1" :title="t('month.details.scheduled')">
                    <RotateCwFadingClockIcon class="text-quiet-icon size-3" aria-hidden="true" />
                    <span class="sr-only">{{ t('month.details.scheduled') }}: </span><span>{{ parts(pending(tile)).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                  </span>
                  <span v-if="tot.done.withdrawals" class="flex items-center gap-1" :title="t('month.withdrawals')">
                    <ArrowUpRightIcon class="text-quiet-icon size-3" aria-hidden="true" />
                    <span class="sr-only">{{ t('month.withdrawals') }}: </span><span>{{ parts(tot.done.withdrawals).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                  </span>
                </template>
                <template v-else>
                  <span v-if="overBy(tile)" class="flex items-center gap-1" :title="t('month.details.over')">
                    <CalendarClockIcon class="text-quiet-icon size-3" aria-hidden="true" />
                    <span class="sr-only">{{ t('month.details.over') }}: </span>
                    <MinusIcon class="text-destructive size-3" aria-hidden="true" /><span>{{ parts(overBy(tile)).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                  </span>
                  <!-- Income has no plan; what is still expected shows here, like "to pay" (owner, 6 Dec 2026) -->
                  <span v-else-if="pending(tile)" class="flex items-center gap-1" :title="t(isIncome(tile) ? 'month.details.toReceive' : 'month.details.toPay')">
                    <RotateCwFadingClockIcon class="text-quiet-icon size-3" aria-hidden="true" />
                    <span class="sr-only">{{ t(isIncome(tile) ? 'month.details.toReceive' : 'month.details.toPay') }}: </span><span>{{ parts(pending(tile)).num }}&nbsp;<span class="text-[10px]">{{ parts(0).sym }}</span></span>
                  </span>
                </template>
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent class="w-64 gap-1.5 p-3" side="bottom" align="start" @open-auto-focus.prevent @close-auto-focus.prevent @pointerenter="keepOpen" @pointerleave="hover(null, $event)">
            <p class="text-xs font-medium">{{ t(`groups.${tile.group}`) }}</p>
            <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs tabular-nums">
              <template v-for="[name, value, mark] in details(tile)" :key="name">
                <div v-if="mark === 'total'" class="col-span-2 my-0.5 border-t" aria-hidden="true" />
                <dt class="flex items-center gap-1" :class="mark === 'total' ? 'font-medium' : 'text-muted-foreground'">
                  {{ name }}<TriangleAlertIcon v-if="mark === 'warn'" class="text-warning size-3" aria-hidden="true" />
                </dt>
                <dd class="text-right" :class="mark === 'bad' ? 'text-destructive font-medium' : mark === 'total' ? 'font-medium' : ''">{{ money(value) }}</dd>
              </template>
            </dl>
            <!-- savings used for everyday costs: a short note under a line, below the numbers (owner, 6 Dec 2026) -->
            <p v-if="isSavings(tile) && tot.done.everyday" class="mt-1 flex items-start gap-1.5 border-t pt-2 text-xs">
              <TriangleAlertIcon class="text-warning mt-px size-3.5 shrink-0" aria-hidden="true" />
              <span>{{ t('month.everydayNote') }}</span>
            </p>
          </PopoverContent>
        </Popover>
      </li>
    </ul>
  </section>
</template>
