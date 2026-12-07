<script setup lang="ts">
// One group (Income, Expenses, Bills, Debt, Savings): its items, and a light "+ Add" row at the bottom.
// A switch in the header shows Items or Categories (one row per category with plans; owner, 6 Dec 2026), remembered per section.
// In Categories the header carries the whole group: "Total of Plan · Left" (plan editable, ↺) and the group's bar under it.
import { computed, nextTick, ref } from 'vue'
import { ListIcon, PlusIcon, TagsIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Group } from '@/budget/types'
import { has, isInflow } from '@/budget/types'
import { itemsIn, prefs, toggleDone } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { monthLong } from '@/budget/dates'
import ItemRow from './ItemRow.vue'
import ItemForm from './ItemForm.vue'
import CategoryTable from './CategoryTable.vue'
import ProgressBar from './ProgressBar.vue'
import PlanCell from './PlanCell.vue'
import InfoTip from '@/components/InfoTip.vue'
import { fillsUp, groupFill, groupInk, groupRow, leftOf, stepWords, stripes } from './planRows'
import type { SectionView } from '@/budget/store'
import { itemCols } from './itemCols'

const props = defineProps<{ group: Group; month: string }>()
const emit = defineEmits<{ goTo: [month: string, itemId: string] }>()

const items = computed(() => itemsIn(props.month).filter((i) => i.group === props.group))
const total = computed(() =>
  items.value.reduce((s, i) => s + (props.group === 'savings' && i.direction === 'withdrawal' ? -i.amount : i.amount), 0),
)
const editing = ref<string | null>(null) // item id, or 'new'
const formKey = ref(0)
const views: SectionView[] = ['items', 'categories']
const viewIcon = { items: ListIcon, categories: TagsIcon }
// Categories view only for groups with plans (Income: no value there, owner 6 Dec 2026)
const view = computed({
  get: () => (has(props.group, 'plan') ? prefs.sectionView[props.group] ?? 'items' : 'items'),
  set: (v: SectionView) => (prefs.sectionView = { ...prefs.sectionView, [props.group]: v }),
})

/** Opens the form for an item or a new one ('new'); the Categories view switches back to Items first. */
function open(id: string | null, scroll = false) {
  if (id) view.value = 'items'
  editing.value = id
  // from "+ Add transaction": bring the form into the middle of the screen (the sticky rows would cover the top)
  if (scroll) nextTick(() => root.value?.querySelector('[role=group]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
}
const root = ref<HTMLElement>()
defineExpose({ open })
function onSaved(again: boolean) {
  if (again) formKey.value++ // a fresh empty form for the next item
  else editing.value = null
}
function onToggle(id: string) {
  const item = items.value.find((i) => i.id === id)!
  const way = isInflow(item) ? 'in' : 'out'
  const res = toggleDone(id)
  if (!res.done) return
  const text = t(`toast.paid.${way}`) + (res.movedTo ? ` (${t('toast.movedTo', { month: monthLong(res.movedTo) })})` : '')
  showToast(text, {
    label: t('toast.changeDate'),
    run: () => (res.movedTo ? emit('goTo', res.movedTo, id) : open(id)),
  })
}
const gRow = computed(() => groupRow(props.month, props.group))
const gLeft = computed(() => leftOf(gRow.value))
const plain = (v: number) => formatMoney(v, prefs.currency, { symbol: false })
// tooltips on the header amounts
const tipTotal = computed(() => {
  const w = stepWords(props.group)
  return `${w.done} ${plain(gRow.value.paid)} · ${w.open} ${plain(gRow.value.used - gRow.value.paid)}`
})
const tipLeft = computed(() => t('cats.tipLeft', { plan: plain(gRow.value.plan ?? 0), total: plain(gRow.value.used) }))
const tipPlan = computed(() => {
  const r = gRow.value
  const base = t('cats.tipPlan', { month: monthLong(props.month) })
  return r.own && r.defaultPlan ? `${base} · ${t('cats.tipDefault', { plan: plain(r.defaultPlan) })}` : base
})
const leftWord = computed(() => (fillsUp(props.group) ? t('month.leftToSave') : t('cats.left')))
// the bar's legend, under the group's bar
const legend = computed(() => {
  const w = stepWords(props.group)
  return [
    { key: 'done', label: w.done, cls: groupFill[props.group], style: {} },
    { key: 'open', label: w.open, cls: groupInk[props.group], style: stripes },
    { key: 'left', label: w.left, cls: 'bg-muted', style: {} },
  ]
})
const dot: Record<Group, string> = { income: 'bg-income', expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' }
</script>

<template>
  <section ref="root" class="bg-card text-card-foreground rounded-lg border" :aria-labelledby="`sec-${group}`" :data-tour="`section-${group}`">
    <header class="border-b px-4 py-2.5">
      <div class="flex flex-wrap items-start gap-x-2 gap-y-1">
      <!-- name + switch stay on one line, centered with each other -->
      <div class="flex min-h-7 items-center gap-2">
      <span class="size-2.5 shrink-0 rounded-full" :class="dot[group]" aria-hidden="true" />
      <h2 :id="`sec-${group}`" class="text-base font-semibold">{{ t(`groups.${group}`) }}</h2>
      <div v-if="has(group, 'plan')" class="bg-muted ml-2 inline-flex rounded-md p-0.5" role="radiogroup" :aria-label="t('section.view', { group: t(`groups.${group}`) })" data-tour="view-switch">
        <button
          v-for="v in views"
          :key="v"
          type="button"
          role="radio"
          :aria-checked="view === v"
          class="aria-checked:bg-card aria-checked:text-foreground text-muted-foreground focus-visible:ring-ring/50 flex items-center gap-1 rounded-sm px-1.5 py-1 text-xs font-medium outline-none aria-checked:shadow-xs focus-visible:ring-3 sm:px-2 sm:py-0.5"
          :title="t(`section.views.${v}`)"
          @click="view = v"
        >
          <!-- icon + label on computers, icon only on phones (owner, 6 Dec 2026) -->
          <component :is="viewIcon[v]" class="size-3.5" aria-hidden="true" />
          <span class="sr-only sm:not-sr-only">{{ t(`section.views.${v}`) }}</span>
        </button>
      </div>
      </div>
      <span v-if="view === 'items'" class="text-muted-foreground ml-auto self-center text-sm tabular-nums">
        <span class="sr-only">{{ t('section.total') }}: </span>{{ formatMoney(total, prefs.currency) }}
      </span>
      <!-- Categories (owner, 6 Dec 2026): the whole group, top right where Items shows its Total, aligned right in two
           lines: "3 339,31 / 4 000 zł ↺" (Total / Plan, plan editable) and "Left 660,69 zł" (one style, red below zero;
           Savings "Left to save"). No plan: the Total with currency, then "Set plan". -->
      <!-- phones (owner, 6 Dec 2026): one line under the name, Total / Plan on the left and Left on the right -->
      <div v-else class="mt-0.5 ml-auto flex w-full items-center justify-between gap-x-3 self-start text-[13px] tabular-nums sm:mt-0 sm:w-auto sm:flex-col sm:items-end sm:justify-start sm:text-sm">
        <div class="flex items-center gap-1">
          <!-- tooltips (owner, 6 Dec 2026): hover on computers, tap on phones; the plan's only on hover (a tap edits it) -->
          <InfoTip :text="tipTotal"><span class="sr-only">{{ t('cats.total') }}: </span>{{ gRow.plan ? plain(gRow.used) : formatMoney(gRow.used, prefs.currency) }}</InfoTip>
          <template v-if="gRow.plan">
            <span class="text-muted-foreground" aria-hidden="true">/</span>
            <span class="sr-only">{{ t('cats.plan') }}: </span>
            <PlanCell :row="gRow" :month="month" with-currency :hint="tipPlan" />
          </template>
        </div>
        <!-- label and amount in one style, small and muted like the table's column headers (owner, 6 Dec 2026); red below zero -->
        <div v-if="gLeft !== undefined" class="text-xs sm:mt-1" :class="gLeft < 0 ? 'text-destructive' : 'text-muted-foreground'">
          <InfoTip :text="tipLeft">{{ leftWord }} {{ formatMoney(gLeft, prefs.currency) }}</InfoTip>
        </div>
        <PlanCell v-else :row="gRow" :month="month" class="-mr-1" />
      </div>
      </div>
      <!-- then the group's bar and, right under it, the bar's legend -->
      <template v-if="view === 'categories'">
        <!-- phones: the amounts line sits 2 px lower, closer to the bar (owner, 6 Dec 2026) -->
        <ProgressBar :row="gRow" class="mt-1 sm:mt-1.5" />
        <!-- legend 10 px (owner, 6 Dec 2026) -->
        <p class="text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 text-[10px] leading-4" aria-hidden="true">
          <span v-for="k in legend" :key="k.key" class="flex items-center gap-1"><span class="h-1.5 w-3 rounded-full" :class="k.cls" :style="k.style" />{{ k.label }}</span>
        </p>
      </template>
    </header>

    <div class="p-2">
      <CategoryTable v-if="view === 'categories'" :group="group" :month="month" />
      <template v-else>
      <div
        v-if="items.length"
        :class="['text-muted-foreground hidden px-2 pb-1 text-xs font-medium md:grid', itemCols]"
        aria-hidden="true"
      >
        <span>{{ t('section.columns.date') }}</span>
        <span>{{ t('section.columns.title') }}</span>
        <span>{{ t('section.columns.place') }}</span>
        <span>{{ t('section.columns.category') }}</span>
        <span class="text-right">{{ t('section.columns.amount') }}</span>
        <span :class="!has(group, 'status') && 'invisible'">{{ t('section.columns.status') }}</span>
        <span class="sr-only">{{ t('section.columns.actions') }}</span>
      </div>
      <ul class="divide-border/50 flex flex-col divide-y">
        <li v-for="item in items" :key="item.id">
          <ItemForm v-if="editing === item.id" :group="group" :month="month" :item="item" class="my-1" @close="open(null)" @saved="onSaved" />
          <ItemRow v-else :item="item" @edit="open(item.id)" @toggle="onToggle(item.id)" />
        </li>
      </ul>

      </template>

      <ItemForm v-if="editing === 'new'" :key="formKey" :group="group" :month="month" class="mt-1" @close="open(null)" @saved="onSaved" />
      <!-- "+ Add" on the right (owner, 6 Dec 2026), quiet gray as before -->
      <div v-else class="mt-0.5 flex justify-end">
      <button
        type="button"
        class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-2 rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-3"
        @click="open('new')"
      >
        <PlusIcon class="size-4" aria-hidden="true" />
        {{ t('section.add') }}
        <span class="sr-only">{{ t('section.addTo', { group: t(`groups.${group}`) }) }}</span>
      </button>
      </div>
    </div>
  </section>
</template>
