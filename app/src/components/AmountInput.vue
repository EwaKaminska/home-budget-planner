<script setup lang="ts">
// Amount field that accepts sums: "53*2", "120+35,50". Outside the field it shows the result,
// inside it shows what was typed. A sum it can't read is marked and keeps the old value.
import { computed, ref, watch } from 'vue'
import { cn } from 'cn'
import { formatMoney, isFormula, parseAmount, plainAmount } from '@/budget/money'
import { prefs } from '@/budget/store'
import type { Currency } from '@/budget/money'
import { t } from '@/i18n'

const props = defineProps<{
  id?: string
  amount: number | null
  formula?: string
  invalid?: boolean
  class?: string
  describedby?: string
  label?: string
  currency?: Currency // shown in this currency instead of the saved one (the start window, before Save)
}>()
const emit = defineEmits<{
  change: [value: { amount: number | null; formula?: string; valid: boolean }]
}>()

const focused = ref(false)
const text = ref('')
const bad = ref(false)
const source = () => props.formula ?? (props.amount === null ? '' : plainAmount(props.amount, props.currency ?? prefs.currency))
watch(() => [props.amount, props.formula], () => { if (!focused.value) text.value = source() }, { immediate: true })

const shown = computed(() => {
  if (focused.value || bad.value) return text.value
  return props.amount === null ? '' : formatMoney(props.amount, props.currency ?? prefs.currency)
})

/** Reads the field; called on blur and before saving. */
function commit() {
  const raw = text.value.trim()
  if (!raw) {
    bad.value = false
    emit('change', { amount: null, valid: true })
    return true
  }
  const value = parseAmount(raw)
  bad.value = value === null
  emit('change', value === null ? { amount: props.amount, formula: props.formula, valid: false } : { amount: value, formula: isFormula(raw) ? raw : undefined, valid: true })
  return value !== null
}
defineExpose({ commit })

function onFocus(e: FocusEvent) {
  focused.value = true
  if (!bad.value) text.value = source()
  requestAnimationFrame(() => (e.target as HTMLInputElement).select())
}
function onBlur() {
  focused.value = false
  commit()
}
</script>

<template>
  <input
    :id="id"
    :value="shown"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    :aria-label="label"
    :aria-invalid="bad || invalid || undefined"
    :aria-describedby="describedby"
    :title="bad ? t('form.invalidAmount') : formula && !focused ? formula : undefined"
    :class="cn(
      'border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 h-9 w-full min-w-0 rounded-md border bg-transparent px-2.5 py-1 text-right text-base tabular-nums shadow-xs outline-none focus-visible:ring-3 aria-invalid:ring-3 md:text-sm',
      props.class,
    )"
    @focus="onFocus"
    @blur="onBlur"
    @input="text = ($event.target as HTMLInputElement).value; bad = false"
    @keydown.enter="commit()"
  >
</template>
