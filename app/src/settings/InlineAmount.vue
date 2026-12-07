<script setup lang="ts">
// A default plan (or a goal's target) you can change in place, in the style of the Month view's plans:
// muted, dotted underline = can be edited; "Set plan" when empty. Empty field = no value.
import { nextTick, ref, useId } from 'vue'
import AmountInput from '@/components/AmountInput.vue'
import { prefs } from '@/budget/store'
import { formatMoney } from '@/budget/money'

const props = defineProps<{ value?: number; label: string; empty: string; placeholder?: string }>()
const emit = defineEmits<{ save: [value: number | undefined] }>()
const id = useId()
const editing = ref(false)
function start() {
  editing.value = true
  nextTick(() => (document.getElementById(id) as HTMLInputElement | null)?.focus())
}
function onChange(v: { amount: number | null; valid: boolean }) {
  if (!v.valid || !editing.value) return
  editing.value = false
  const next = v.amount === null || v.amount <= 0 ? undefined : v.amount
  if (next !== props.value) emit('save', next)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); editing.value = false }
  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
}
</script>

<template>
  <span v-if="editing" class="block w-28" @keydown="onKey">
    <AmountInput :id="id" :amount="value ?? null" :label="label" class="h-8 px-1.5 text-right" @change="onChange" />
  </span>
  <button
    v-else
    type="button"
    class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1 py-1 tabular-nums underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-3"
    :aria-label="label"
    @click="start"
  >
    {{ value ? formatMoney(value, prefs.currency, { short: true }) : empty }}
  </button>
</template>
