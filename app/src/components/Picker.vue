<script setup lang="ts">
// A text field with a list to pick from (category, place, goal). Typing filters the list;
// "+ Add …" creates a new value right here. Keys: ↓ ↑ move, Enter picks, Tab picks and moves on, Esc closes.
// While the list is closed, Enter and Esc are left to the form (save / cancel).
import { computed, nextTick, ref, useId, watch } from 'vue'
import { cn } from 'cn'
import { PlusIcon, CheckIcon, ChevronDownIcon } from '@/components/icons'
import { t } from '@/i18n'

export interface Option {
  id: string
  label: string
  hint?: string
}
const props = defineProps<{
  id?: string
  modelValue?: string
  options: Option[]
  noneLabel?: string // shown as the first option when the value may be empty (goal)
  placeholder?: string
  invalid?: boolean
  canAdd?: boolean
}>()
const emit = defineEmits<{
  'update:modelValue': [id: string | undefined]
  add: [name: string]
}>()

const listId = useId()
const input = ref<HTMLInputElement>()
const open = ref(false)
const query = ref('')
const typed = ref(false)
const active = ref(0)

const selected = computed(() => props.options.find((o) => o.id === props.modelValue))
const NONE = '__none__'
const ADD = '__add__'
const rows = computed(() => {
  const q = typed.value ? query.value.trim().toLowerCase() : ''
  const list: Option[] = []
  if (props.noneLabel && !q) list.push({ id: NONE, label: props.noneLabel })
  list.push(...props.options.filter((o) => !q || o.label.toLowerCase().includes(q)))
  const exact = props.options.some((o) => o.label.toLowerCase() === q)
  if (props.canAdd && q && !exact) list.push({ id: ADD, label: t('picker.add', { name: query.value.trim() }) })
  return list
})
const showsAdd = computed(() => rows.value.some((r) => r.id === ADD))
watch(rows, () => {
  if (active.value >= rows.value.length) active.value = Math.max(0, rows.value.length - 1)
})

const reset = () => {
  query.value = selected.value?.label ?? ''
  typed.value = false
}
watch(selected, () => { if (!open.value) reset() }, { immediate: true })

function show() {
  if (open.value) return
  open.value = true
  const i = rows.value.findIndex((r) => r.id === (props.modelValue ?? NONE))
  active.value = Math.max(0, i)
}
function choose(row: Option | undefined) {
  if (!row) return
  if (row.id === ADD) emit('add', query.value.trim())
  else emit('update:modelValue', row.id === NONE ? undefined : row.id)
  open.value = false
  typed.value = false
  nextTick(reset)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (!open.value) return show()
    const n = rows.value.length
    active.value = (active.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
    nextTick(() => document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({ block: 'nearest' }))
  } else if (e.key === 'Enter' && open.value) {
    e.preventDefault()
    e.stopPropagation()
    choose(rows.value[active.value])
  } else if (e.key === 'Tab' && open.value && typed.value) {
    choose(rows.value[active.value]) // focus moves on as usual
  } else if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    e.stopPropagation()
    open.value = false
    reset()
  }
}
function onInput(e: Event) {
  query.value = (e.target as HTMLInputElement).value
  typed.value = true
  active.value = 0
  show()
  // with typed text, start on the first real match, not on "None"
  if (rows.value[0]?.id === NONE && rows.value.length > 1) active.value = 1
}
function onBlur() {
  if (!open.value) return reset()
  const q = query.value.trim().toLowerCase()
  const exact = props.options.find((o) => o.label.toLowerCase() === q)
  open.value = false
  if (typed.value && exact) emit('update:modelValue', exact.id)
  else if (typed.value && !q && props.noneLabel) emit('update:modelValue', undefined)
  nextTick(reset)
}
defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <div class="relative">
    <input
      :id="id"
      ref="input"
      :value="query"
      type="text"
      role="combobox"
      autocomplete="off"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open ? `${listId}-${active}` : undefined"
      :aria-invalid="invalid || undefined"
      :placeholder="placeholder ?? noneLabel"
      :class="cn('border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 aria-invalid:border-destructive dark:bg-input/30 h-9 w-full min-w-0 rounded-md border bg-transparent py-1 pr-8 pl-2.5 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:ring-3 aria-invalid:ring-3 md:text-sm')"
      @focus="($event.target as HTMLInputElement).select()"
      @click="show"
      @input="onInput"
      @keydown="onKey"
      @blur="onBlur"
    >
    <ChevronDownIcon class="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" aria-hidden="true" />
    <div
      v-if="open"
      class="bg-popover text-popover-foreground ring-foreground/10 absolute top-full left-0 z-40 mt-1 w-full min-w-56 overflow-hidden rounded-md text-sm shadow-md ring-1"
      @mousedown.prevent
    >
      <ul :id="listId" role="listbox" class="max-h-64 overflow-y-auto p-1">
        <li
          v-for="(row, i) in rows"
          :id="`${listId}-${i}`"
          :key="row.id"
          role="option"
          :aria-selected="i === active"
          :class="cn('flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5', i === active && 'bg-accent text-accent-foreground', row.id === ADD && 'text-primary font-medium')"
          @mouseenter="active = i"
          @click="choose(row)"
        >
          <PlusIcon v-if="row.id === ADD" class="size-4 shrink-0" aria-hidden="true" />
          <CheckIcon v-else-if="row.id === (modelValue ?? (noneLabel ? NONE : ''))" class="size-4 shrink-0" aria-hidden="true" />
          <span v-else class="size-4 shrink-0" />
          <span class="min-w-0 flex-1 truncate" :class="row.id === NONE && 'text-muted-foreground'">{{ row.label }}</span>
          <span v-if="row.hint" class="text-muted-foreground shrink-0 text-xs">{{ row.hint }}</span>
        </li>
        <li v-if="!rows.length" class="text-muted-foreground px-2 py-1.5">{{ t('picker.noResults') }}</li>
      </ul>
      <div v-if="showsAdd && $slots.addOptions" class="border-t p-2">
        <slot name="addOptions" />
      </div>
    </div>
  </div>
</template>
