<script setup lang="ts">
// Month and year pickers (changed separately), ‹ › one month back/forward side by side, and a calendar icon that jumps to
// this month (only when another month is open). The current month is marked in the month list ("December · now").
import { computed } from 'vue'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CalendarCheckIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/icons'
import { t } from '@/i18n'
import { addMonths, monthLong, monthName, thisMonth } from '@/budget/dates'

const props = defineProps<{ month: string }>()
const emit = defineEmits<{ 'update:month': [string] }>()

const year = computed(() => Number(props.month.slice(0, 4)))
const m = computed(() => Number(props.month.slice(5, 7)))
const years = computed(() => {
  const now = Number(thisMonth().slice(0, 4))
  const from = Math.min(now - 3, year.value)
  const to = Math.max(now + 3, year.value)
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
})
const set = (y: number, mm: number) => emit('update:month', `${y}-${String(mm).padStart(2, '0')}`)
const isNow = computed(() => props.month === thisMonth())
const nowYear = computed(() => Number(thisMonth().slice(0, 4)))
const nowMonth = computed(() => Number(thisMonth().slice(5, 7)))
// the "· now" mark only on wider screens; on phones it doesn't fit in the field
const wide = window.matchMedia('(min-width: 640px)').matches
</script>

<template>
  <nav class="flex w-full flex-wrap items-center gap-x-2 gap-y-2" :aria-label="monthLong(month)" data-tour="month-nav">
    <div class="flex w-full items-center gap-1.5 sm:w-auto sm:gap-2">
      <label class="sr-only" for="pick-month">{{ t('month.monthPicker') }}</label>
      <NativeSelect
        id="pick-month"
        :model-value="m"
        class="min-w-0 flex-1 sm:flex-none [&_select]:h-10 [&_select]:pr-9 [&_select]:text-lg [&_select]:font-semibold"
        @update:model-value="set(year, Number($event))"
      >
        <option v-for="i in 12" :key="i" :value="i">{{ wide && year === nowYear && i === nowMonth ? t('month.nowMark', { month: monthName(i) }) : monthName(i) }}</option>
      </NativeSelect>
      <label class="sr-only" for="pick-year">{{ t('month.yearPicker') }}</label>
      <NativeSelect
        id="pick-year"
        :model-value="year"
        class="shrink-0 [&_select]:h-10 [&_select]:pr-9 [&_select]:text-lg [&_select]:font-semibold"
        @update:model-value="set(Number($event), m)"
      >
        <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
      </NativeSelect>
      <!-- ‹ › side by side after the year (owner, 6 Dec 2026) -->
      <Button variant="outline" size="icon-lg" class="shrink-0" @click="emit('update:month', addMonths(month, -1))">
        <ChevronLeftIcon />
        <span class="sr-only">{{ t('month.prev') }}</span>
      </Button>
      <Button variant="outline" size="icon-lg" class="shrink-0" @click="emit('update:month', addMonths(month, 1))">
        <ChevronRightIcon />
        <span class="sr-only">{{ t('month.next') }}</span>
      </Button>
      <Tooltip v-if="!isNow" :delay-duration="200">
        <TooltipTrigger as-child>
          <Button variant="outline" size="icon-lg" class="shrink-0" @click="emit('update:month', thisMonth())">
            <CalendarCheckIcon />
            <span class="sr-only">{{ t('month.goToNow') }}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{{ t('month.goToNow') }}</TooltipContent>
      </Tooltip>
    </div>
    <div class="ml-auto"><slot /></div>
  </nav>
</template>
