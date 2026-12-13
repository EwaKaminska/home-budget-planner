<script setup lang="ts">
// Repeat options like Google Calendar: every week, chosen weekdays, every X days, every month, every X months; optional end date.
import { computed, ref, useId, watch } from 'vue'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import DateInput from '@/components/DateInput.vue'
import { t } from '@/i18n'
import type { Repeat } from '@/budget/types'
import { parseDate, weekdayShort } from '@/budget/dates'

const props = defineProps<{ repeat: Repeat | null | undefined; until?: string; start: string }>()
const emit = defineEmits<{ 'update:repeat': [Repeat | null]; 'update:until': [string | undefined] }>()

type Kind = 'none' | 'weekly' | 'weekdays' | 'days' | 'monthly' | 'months'
const kindOf = (r: Repeat | null | undefined): Kind => {
  if (!r) return 'none'
  if (r.kind === 'days') return 'days'
  if (r.kind === 'monthly') return r.interval > 1 ? 'months' : 'monthly'
  return r.weekdays.length > 1 || r.interval > 1 ? 'weekdays' : 'weekly'
}
const kind = ref<Kind>(kindOf(props.repeat))
watch(() => props.repeat, (r) => { if (kindOf(r) !== kind.value && !(kind.value === 'weekdays' && r?.kind === 'weekly')) kind.value = kindOf(r) })

const startDay = computed(() => parseDate(props.start).getDay())
const interval = computed(() => props.repeat?.interval ?? 1)
const weekdays = computed(() => (props.repeat?.kind === 'weekly' && props.repeat.weekdays.length ? props.repeat.weekdays : [startDay.value]))

function setKind(k: Kind) {
  kind.value = k
  const n = Math.max(2, interval.value)
  const map: Record<Kind, Repeat | null> = {
    none: null,
    weekly: { kind: 'weekly', interval: 1, weekdays: [startDay.value] },
    weekdays: { kind: 'weekly', interval: 1, weekdays: weekdays.value },
    days: { kind: 'days', interval: props.repeat?.kind === 'days' ? interval.value : 2 },
    monthly: { kind: 'monthly', interval: 1 },
    months: { kind: 'monthly', interval: n },
  }
  emit('update:repeat', map[k])
  if (k === 'none') emit('update:until', undefined)
}
function setInterval(v: string | number) {
  const n = Math.min(365, Math.max(1, Math.round(Number(v) || 1)))
  if (props.repeat) emit('update:repeat', { ...props.repeat, interval: n } as Repeat)
}
function toggleDay(d: number) {
  if (props.repeat?.kind !== 'weekly') return
  const set = new Set(weekdays.value)
  if (set.has(d)) { if (set.size > 1) set.delete(d) } else set.add(d)
  emit('update:repeat', { ...props.repeat, weekdays: [...set] })
}
const ends = computed(() => (props.until ? 'date' : 'never'))
const ids = { kind: useId(), every: useId(), ends: useId(), until: useId() }
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0]
</script>

<template>
  <div class="flex flex-wrap items-end gap-x-3 gap-y-2">
    <div class="flex flex-col gap-1">
      <label :for="ids.kind" class="text-muted-foreground text-xs font-medium">{{ t('form.repeat') }}</label>
      <NativeSelect :id="ids.kind" :model-value="kind" class="w-56" @update:model-value="setKind($event as Kind)">
        <option value="none">{{ t('repeat.none') }}</option>
        <option value="weekly">{{ t('repeat.weekly') }}</option>
        <option value="weekdays">{{ t('repeat.weekdays') }}</option>
        <option value="days">{{ t('repeat.days') }}</option>
        <option value="monthly">{{ t('repeat.monthly') }}</option>
        <option value="months">{{ t('repeat.months') }}</option>
      </NativeSelect>
    </div>

    <div v-if="kind === 'days' || kind === 'months'" class="flex flex-col gap-1">
      <label :for="ids.every" class="text-muted-foreground text-xs font-medium">{{ t('repeat.every') }}</label>
      <div class="flex items-center gap-2">
        <Input :id="ids.every" type="number" min="1" :model-value="interval" class="w-20" @update:model-value="setInterval" />
        <span class="text-sm">{{ t(kind === 'days' ? 'repeat.daysUnit' : 'repeat.monthsUnit') }}</span>
      </div>
    </div>

    <fieldset v-if="kind === 'weekdays'" class="flex flex-col gap-1">
      <legend class="text-muted-foreground mb-1 text-xs font-medium">{{ t('repeat.on') }}</legend>
      <div class="flex gap-1">
        <button
          v-for="d in MONDAY_FIRST"
          :key="d"
          type="button"
          :aria-pressed="weekdays.includes(d)"
          class="border-input aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:border-primary focus-visible:ring-ring/50 h-9 min-w-10 rounded-md border px-1.5 text-xs font-medium outline-none focus-visible:ring-3"
          @click="toggleDay(d)"
        >
          {{ weekdayShort(d) }}
        </button>
      </div>
    </fieldset>

    <template v-if="kind !== 'none'">
      <div class="flex flex-col gap-1">
        <label :for="ids.ends" class="text-muted-foreground text-xs font-medium">{{ t('repeat.until') }}</label>
        <NativeSelect
          :id="ids.ends"
          :model-value="ends"
          class="w-32"
          @update:model-value="emit('update:until', $event === 'date' ? (until ?? start) : undefined)"
        >
          <option value="never">{{ t('repeat.never') }}</option>
          <option value="date">{{ t('repeat.onDate') }}</option>
        </NativeSelect>
      </div>
      <div v-if="until" class="flex flex-col gap-1">
        <label :for="ids.until" class="sr-only">{{ t('repeat.onDate') }}</label>
        <DateInput :id="ids.until" :min="start" :model-value="until" class="w-40" @update:model-value="emit('update:until', String($event) || undefined)" />
      </div>
    </template>
  </div>
</template>
