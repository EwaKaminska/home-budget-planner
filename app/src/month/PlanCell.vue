<script setup lang="ts">
// A plan amount you can change for this month (the default is set in Settings): same size and weight as the amounts around
// it, a little lighter (muted), dotted underline = can be edited; click to edit;
// "Set plan" when there is none; empty = no plan this month. A plan changed for this month shows a small ↺ icon after
// it (tooltip "Use default (X)"): back to the default (owner, 6 Dec 2026).
import { nextTick, ref } from 'vue'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import AmountInput from '@/components/AmountInput.vue'
import { RotateCcwIcon } from '@/components/icons'
import { t } from '@/i18n'
import { prefs, setMonthPlan } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { monthLong } from '@/budget/dates'
import type { PlanRow } from './planRows'

const props = defineProps<{ row: PlanRow; month: string; keepSlot?: boolean; withCurrency?: boolean; hint?: string }>()
const short = (v: number) => formatMoney(v, prefs.currency, { short: true, symbol: false })
const inputId = `plan-${props.row.group}-${props.row.key}-${Math.random().toString(36).slice(2, 6)}`

const editing = ref(false)
function start() {
  editing.value = true
  nextTick(() => (document.getElementById(inputId) as HTMLInputElement | null)?.focus())
}
function onChange(v: { amount: number | null; valid: boolean }) {
  if (!v.valid || !editing.value) return
  editing.value = false
  const r = props.row
  if (v.amount === (r.plan ?? null)) return
  // empty = no plan this month (null keeps a default from coming back); undefined = nothing stored
  setMonthPlan(props.month, r.target, v.amount === null ? (r.defaultPlan !== undefined || r.isGroup ? null : undefined) : v.amount)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); editing.value = false }
  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
}
const resetText = () => (props.row.defaultPlan ? t('cats.reset', { plan: short(props.row.defaultPlan) }) : t('cats.resetNone'))
const label = () => t('cats.editPlan', { name: props.row.name, month: monthLong(props.month) })
</script>

<template>
  <span class="flex items-center justify-end gap-0.5">
    <span v-if="editing" class="w-full min-w-16 max-w-28" @keydown="onKey">
      <AmountInput :id="inputId" :amount="row.plan ?? null" :label="label()" class="h-7 px-1.5 text-right" @change="onChange" />
    </span>
    <template v-else>
      <!-- optional hint on hover (computers); on phones a tap edits -->
      <Tooltip :delay-duration="200" :disabled="!hint">
      <TooltipTrigger as-child>
      <button
        type="button"
        class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1 tabular-nums underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-3"
        :aria-label="label()"
        @click="start"
      >
        {{ row.plan ? (withCurrency ? formatMoney(row.plan, prefs.currency, { short: true }) : short(row.plan)) : t('cats.setPlan') }}
      </button>
      </TooltipTrigger>
      <TooltipContent v-if="hint">{{ hint }}</TooltipContent>
      </Tooltip>
      <!-- ↺ after the amount (owner, 6 Dec 2026); in the table its place is kept, so the amounts line up -->
      <Tooltip v-if="row.own" :delay-duration="200">
        <TooltipTrigger as-child>
          <button
            type="button"
            class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 inline-flex size-6 -mr-1 shrink-0 items-center justify-center rounded-sm outline-none focus-visible:ring-3"
            :aria-label="resetText()"
            @click="setMonthPlan(month, row.target, undefined)"
          >
            <RotateCcwIcon class="size-3.5" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{{ resetText() }}</TooltipContent>
      </Tooltip>
      <span v-else-if="keepSlot" class="size-6 shrink-0" aria-hidden="true" />
    </template>
  </span>
</template>
