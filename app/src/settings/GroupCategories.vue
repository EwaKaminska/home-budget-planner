<script setup lang="ts">
// Settings › Categories, one group (owner, 6 Dec 2026): its general categories with a default monthly plan (only groups
// with `plan`), the whole group's default plan in the header, a folded list "One-month categories" with their month
// and "Use in every month", and "+ Add category". Deleting a category that items use asks in a window (MoveDialog).
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { ChevronRightIcon, PencilIcon, Trash2Icon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Category, Group } from '@/budget/types'
import { has } from '@/budget/types'
import {
  addCategory, budget, categoryNameTaken, deleteCategory, makeGeneral, prefs, renameCategory, setCategoryDefaultPlan,
  setGroupDefaultPlan, undo, usage, categoryHasPlan, categoryPlan,
} from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { monthLong } from '@/budget/dates'
import InlineName from './InlineName.vue'
import InlineAmount from './InlineAmount.vue'
import AddRow from './AddRow.vue'
import type { MoveRequest } from './MoveDialog.vue'
import { byName, groupDot } from './order'

const props = defineProps<{ group: Group }>()
const emit = defineEmits<{ move: [request: MoveRequest] }>()
const groupName = computed(() => t(`groups.${props.group}`))
const plans = computed(() => has(props.group, 'plan'))

const general = computed(() => byName(budget.value.categories.filter((c) => c.group === props.group && !c.month)))
const oneMonth = computed(() =>
  budget.value.categories
    .filter((c) => c.group === props.group && c.month)
    .sort((a, b) => b.month!.localeCompare(a.month!) || a.name.localeCompare(b.name)),
)
const showOneMonth = ref(false)
const planSum = computed(() => general.value.reduce((s, c) => s + (c.plan ?? 0), 0))
const groupDefault = computed(() => budget.value.plans.groups[props.group])
const money = (v: number) => formatMoney(v, prefs.currency, { short: true })

const check = (exceptId?: string) => (name: string) =>
  categoryNameTaken(props.group, name, exceptId) ? t('settings.nameTaken', { name }) : undefined
const names = ref<Record<string, InstanceType<typeof InlineName> | null>>({})

function remove(c: Category) {
  const use = usage('categoryId', c.id)
  const hasPlan = categoryHasPlan(c)
  if (!use.items && !use.rules && !hasPlan) {
    deleteCategory(c.id)
    showToast(t('settings.deleted', { name: c.name }), { label: t('toast.undo'), run: undo })
    return
  }
  const targets = byName(budget.value.categories.filter((x) => x.group === c.group && x.id !== c.id && !x.month))
  const other = targets.find((x) => x.other)!
  // The amount shown: the default a month, or the one month's plan of a one-month category
  const amount = c.month ? categoryPlan(c.month, c).value : c.plan
  emit('move', {
    title: t('settings.categories.deleteTitle', { name: c.name }),
    name: c.name,
    items: use.items,
    rules: use.rules,
    plan: hasPlan
      ? amount ? t('settings.move.movePlan', { amount: '+' + money(amount) + (c.month ? '' : ' ' + t('settings.categories.aMonth')) }) : t('settings.move.movePlanMonths')
      : undefined,
    options: targets.map((x) => ({ value: x.id, label: x.name })),
    preset: other.id,
    confirm: t('settings.move.confirm'),
    run: (to, movePlan) => {
      deleteCategory(c.id, to, movePlan)
      const target = targets.find((x) => x.id === to)!
      const msg = use.items
        ? t('settings.deletedMoved', { name: c.name, n: use.items, to: target.name })
        : hasPlan && movePlan ? t('settings.deletedPlanMoved', { name: c.name, to: target.name }) : t('settings.deleted', { name: c.name })
      showToast(msg, { label: t('toast.undo'), run: undo })
    },
  })
}
function toEveryMonth(c: Category) {
  makeGeneral(c.id)
  showToast(t('settings.categories.madeGeneral', { name: c.name }))
}
const row = 'grid items-center gap-x-2 px-2 py-1.5 text-sm'
const cols = computed(() => (plans.value ? 'grid-cols-[minmax(0,1fr)_auto_4.5rem]' : 'grid-cols-[minmax(0,1fr)_4.5rem]'))
</script>

<template>
  <section class="bg-card text-card-foreground rounded-lg border" :aria-labelledby="`set-${group}`">
    <header class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5">
      <span class="size-2.5 shrink-0 rounded-full" :class="groupDot[group]" aria-hidden="true" />
      <h2 :id="`set-${group}`" class="text-base font-semibold">{{ groupName }}</h2>
      <!-- the whole group's default plan; empty = the sum of the category plans -->
      <!-- phones: its own line under the name, label left and amount right -->
      <div v-if="plans" class="flex w-full items-center justify-between gap-2 text-sm sm:ml-auto sm:w-auto sm:justify-end">
        <span class="text-muted-foreground text-xs">{{ t('settings.categories.groupPlan') }}</span>
        <InlineAmount
          :value="groupDefault"
          :label="t('settings.categories.editGroupPlan', { group: groupName })"
          :empty="planSum ? t('settings.categories.groupPlanSum', { sum: money(planSum) }) : t('settings.categories.setPlan')"
          @save="(v) => setGroupDefaultPlan(group, v)"
        />
      </div>
    </header>
    <div class="p-2">
      <p v-if="!plans" class="text-muted-foreground px-2 pb-1 text-xs">{{ t('settings.categories.noPlans') }}</p>
      <div role="table" :aria-label="t('cats.label', { group: groupName })">
        <div role="row" :class="[row, cols, 'text-muted-foreground py-1 text-xs']">
          <span role="columnheader">{{ t('settings.categories.category') }}</span>
          <span v-if="plans" role="columnheader" class="text-right">{{ t('settings.categories.plan') }}</span>
          <span role="columnheader"><span class="sr-only">{{ t('section.columns.actions') }}</span></span>
        </div>
        <div class="divide-border/50 divide-y">
          <div v-for="c in general" :key="c.id" role="row" :class="[row, cols]">
            <span role="cell" class="flex min-w-0"><InlineName :ref="(el) => (names[c.id] = el as InstanceType<typeof InlineName> | null)" :name="c.name" :locked="c.other" :check="check(c.id)" @save="(n) => renameCategory(c.id, n)" /></span>
            <span v-if="plans" role="cell" class="text-right">
              <InlineAmount :value="c.plan" :label="t('settings.categories.editPlan', { name: c.name })" :empty="t('settings.categories.setPlan')" @save="(v) => setCategoryDefaultPlan(c.id, v)" />
            </span>
            <span role="cell" class="flex justify-end">
              <template v-if="!c.other">
                <Button variant="ghost" size="icon-sm" class="text-muted-foreground" :aria-label="t('settings.rename', { name: c.name })" @click="names[c.id]?.start()"><PencilIcon /></Button>
                <Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:text-destructive" :aria-label="t('settings.delete', { name: c.name })" @click="remove(c)"><Trash2Icon /></Button>
              </template>
            </span>
          </div>
        </div>
      </div>

      <!-- one-month categories, folded -->
      <div v-if="oneMonth.length" class="mt-1 border-t pt-1">
        <button
          type="button"
          class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium outline-none focus-visible:ring-3"
          :aria-expanded="showOneMonth"
          @click="showOneMonth = !showOneMonth"
        >
          <ChevronRightIcon class="size-3.5 transition-transform" :class="showOneMonth && 'rotate-90'" aria-hidden="true" />
          {{ t('settings.categories.oneMonth', { n: oneMonth.length }) }}
        </button>
        <div v-if="showOneMonth">
          <p class="text-muted-foreground px-2 pb-1 text-xs">{{ t('settings.categories.oneMonthHint') }}</p>
          <ul class="divide-border/50 divide-y">
            <li v-for="c in oneMonth" :key="c.id" class="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5 text-sm">
              <span class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                <InlineName :ref="(el) => (names[c.id] = el as InstanceType<typeof InlineName> | null)" :name="c.name" :check="check(c.id)" @save="(n) => renameCategory(c.id, n)" />
                <span class="text-muted-foreground text-xs">{{ monthLong(c.month!) }}</span>
              </span>
              <span class="ml-auto flex items-center">
                <Button variant="outline" size="xs" @click="toEveryMonth(c)">{{ t('settings.categories.useEveryMonth') }}</Button>
                <Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:text-destructive" :aria-label="t('settings.delete', { name: c.name })" @click="remove(c)"><Trash2Icon /></Button>
              </span>
            </li>
          </ul>
        </div>
      </div>

      <AddRow
        class="mt-1"
        :label="t('settings.categories.add')"
        :field-label="t('settings.categories.newName', { group: groupName })"
        :check="check()"
        @add="(n) => addCategory(group, n)"
      />
    </div>
  </section>
</template>
