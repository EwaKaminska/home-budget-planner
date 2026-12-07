<script setup lang="ts">
// The Month page: a low command center (month navigation, tiles), the chart box, and one section per group.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { CopyIcon, EyeIcon, PlusIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import { GROUPS } from '@/budget/types'
import type { Group } from '@/budget/types'
import { budget, copyMonth, ensureMonth, hasAnyItems, itemsIn, monthsWithItems, openDemo, undo } from '@/budget/store'
import { monthLong } from '@/budget/dates'
import MonthNav from './MonthNav.vue'
import SummaryTiles from './SummaryTiles.vue'
import ChartBox from './ChartBox.vue'
import StillToPay from './StillToPay.vue'
import AddMenu from './AddMenu.vue'
import GroupSection from './GroupSection.vue'

const month = defineModel<string>('month', { required: true })

// Repeating items appear when a month is opened (current and future months only).
// (also when switching between the demo and your own budget)
watch([month, budget], ([m]) => ensureMonth(m), { immediate: true })

const empty = computed(() => itemsIn(month.value).length === 0)
const sections = ref<Partial<Record<Group, InstanceType<typeof GroupSection>>>>({})
function addFirst(group: Group = 'income', scroll = false) {
  firstAdd.value = true
  nextTick(() => sections.value[group]?.open('new', scroll))
}
const firstAdd = ref(false)
watch(month, () => (firstAdd.value = false))

// Copy from another month
const copying = ref(false)
const copyFrom = ref('')
function startCopy() {
  copyFrom.value = monthsWithItems.value.find((m) => m !== month.value) ?? ''
  copying.value = true
}
function doCopy() {
  const n = copyMonth(copyFrom.value, month.value)
  copying.value = false
  showToast(t('toast.copied', { n, month: monthLong(copyFrom.value) }), { label: t('toast.undo'), run: undo })
}
function goTo(m: string, itemId: string) {
  month.value = m
  nextTick(() => {
    const group = itemsIn(m).find((i) => i.id === itemId)?.group
    if (group) sections.value[group]?.open(itemId)
  })
}
// Right column (chart box) on computers, "sticks at its end" (owner's choice, 6 Dec 2026): it sticks under the header
// while it fits the screen; when it is taller, it scrolls with the page until its end shows, then stays. One scrollbar.
const column = ref<HTMLElement | null>(null)
const columnH = ref(0)
const screenH = ref(window.innerHeight)
const headerH = ref(0)
const navH = ref(0) // the sticky month row on computers
const nav = ref<HTMLElement | null>(null)
const wide = ref(false)
const navSticks = ref(false) // from 768 px the month row (with "+ Add transaction") sticks under the header
const gap = 12
let observer: ResizeObserver | undefined
let headerObserver: ResizeObserver | undefined
function measure() {
  screenH.value = window.innerHeight
  headerH.value = document.querySelector('header')?.getBoundingClientRect().height ?? 0
  navH.value = nav.value?.getBoundingClientRect().height ?? 0
  wide.value = window.matchMedia('(min-width: 1024px)').matches
  navSticks.value = window.matchMedia('(min-width: 768px)').matches
}
onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  observer = new ResizeObserver(([e]) => (columnH.value = e!.target.scrollHeight))
  if (column.value) observer.observe(column.value)
  headerObserver = new ResizeObserver(measure) // the demo bar comes and goes
  const header = document.querySelector('header')
  if (header) headerObserver.observe(header)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  observer?.disconnect()
  headerObserver?.disconnect()
})
const columnStyle = computed(() => {
  if (!wide.value) return {}
  const top = headerH.value + navH.value + gap
  return { position: 'sticky' as const, top: `${Math.min(top, screenH.value - columnH.value - gap)}px` }
})
const navStyle = computed(() => (navSticks.value ? { top: `${headerH.value}px` } : {}))
const otherMonths = computed(() => monthsWithItems.value.filter((m) => m !== month.value))
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-3 px-4 pt-4 pb-24 md:pb-4">
    <!-- computers: the month row sticks under the app header, "+ Add transaction" at its right end (owner, 6 Dec 2026) -->
    <!-- -mt-2/py-2 so the sticky row has its own background around it; mb-1 + its bottom padding = the usual 12 px gap
         (a negative bottom margin made it cover the tiles' top edge) -->
    <div ref="nav" class="bg-background z-20 -mt-2 mb-1 py-2 md:sticky" :style="navStyle" data-tour-sticky>
      <MonthNav v-model:month="month">
        <!-- "+ Add transaction" at the top from 768 px, on its own threshold, not the right column's (owner, 6 Dec 2026) -->
        <AddMenu class="hidden md:inline-flex" data-tour="add" @add="addFirst($event, true)" />
      </MonthNav>
    </div>

    <SummaryTiles :month="month" />

    <!-- phones: one column that never grows wider than the screen (an auto column did, by 14 px at 360 px) -->
    <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="order-2 space-y-3 lg:order-1">
        <section v-if="empty && !firstAdd" class="bg-card rounded-lg border px-4 py-8 text-center">
          <h2 class="text-lg font-semibold">{{ t('month.empty.title') }}</h2>
          <p class="text-muted-foreground mx-auto mt-1 max-w-md text-sm">{{ hasAnyItems ? t('month.empty.textOther') : t('month.empty.text') }}</p>
          <div v-if="!copying" class="mt-4 flex flex-wrap justify-center gap-2">
            <Button @click="addFirst()"><PlusIcon data-icon="inline-start" />{{ t('month.empty.add') }}</Button>
            <Button v-if="otherMonths.length" variant="outline" @click="startCopy"><CopyIcon data-icon="inline-start" />{{ t('month.empty.copy') }}</Button>
            <Button v-if="!hasAnyItems" variant="outline" @click="openDemo"><EyeIcon data-icon="inline-start" />{{ t('month.empty.example') }}</Button>
          </div>
          <div v-else class="mx-auto mt-4 flex max-w-md flex-col items-center gap-3">
            <div class="flex flex-wrap items-end justify-center gap-2">
              <div class="flex flex-col items-start gap-1">
                <label for="copy-from" class="text-muted-foreground text-xs font-medium">{{ t('month.empty.copyFrom') }}</label>
                <NativeSelect id="copy-from" v-model="copyFrom" class="w-52">
                  <option v-for="m in otherMonths" :key="m" :value="m">{{ monthLong(m) }}</option>
                </NativeSelect>
              </div>
              <Button @click="doCopy">{{ t('month.empty.copyDo') }}</Button>
              <Button variant="ghost" @click="copying = false">{{ t('month.empty.copyCancel') }}</Button>
            </div>
            <p class="text-muted-foreground text-xs">{{ t('month.empty.copyHint', { open: t('status.open.out') }) }}</p>
          </div>
        </section>
        <template v-if="!empty || firstAdd">
          <GroupSection
            v-for="g in GROUPS"
            :key="g"
            :ref="(el) => (sections[g] = el as InstanceType<typeof GroupSection>)"
            :group="g"
            :month="month"
            @go-to="goTo"
          />
        </template>
      </div>
      <!-- Right column: chart, then "Still to pay" (owner, 6 Dec 2026). Phones: Still to pay above the lists, the chart last
           (the wrapper dissolves into the grid there, so each box takes its own place). -->
      <div ref="column" class="contents lg:order-2 lg:block lg:space-y-3" :style="columnStyle">
        <ChartBox :month="month" class="order-3 lg:order-none" data-tour="chart" />
        <StillToPay :month="month" class="order-1 lg:order-none" data-tour="still-to-pay" @go-to="goTo" />
      </div>
    </div>
    <!-- phones and tablets: the same button sticks to the bottom right -->
    <div class="fixed right-4 bottom-4 z-30 md:hidden">
      <AddMenu side="top" class="shadow-lg" data-tour="add" @add="addFirst($event, true)" />
    </div>
  </div>
</template>
