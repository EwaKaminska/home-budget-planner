<script setup lang="ts">
// One form for adding and editing, shown in place of the row. All fields visible.
// Keys: Tab / Shift+Tab move, Enter saves (in Note: Shift+Enter = new line), Esc cancels. Repeating items ask "Only this one / This and all future ones" in a bar.
import { computed, nextTick, onMounted, reactive, ref, useId } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import AmountInput from '@/components/AmountInput.vue'
import DateInput from '@/components/DateInput.vue'
import Picker from '@/components/Picker.vue'
import RepeatEditor from '@/components/RepeatEditor.vue'
import { Trash2Icon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Group, Item } from '@/budget/types'
import { has, isInflow } from '@/budget/types'
import type { Draft, Scope } from '@/budget/store'
import {
  addCategory, addGoal, addItem, addPlace, budget, categoriesFor, deleteItem, otherPlace, placesFor, ruleById, undo, updateItem,
} from '@/budget/store'
import { dayIn, monthLong, monthOf, parseDate, thisMonth, today } from '@/budget/dates'

const props = defineProps<{ group: Group; month: string; item?: Item }>()
const emit = defineEmits<{ close: []; saved: [again: boolean] }>()

const rule = computed(() => ruleById(props.item?.ruleId))
function initialDate() {
  if (props.month === thisMonth()) return today()
  return dayIn(props.month, parseDate(today()).getDate())
}
const original: Draft = props.item
  ? {
      ...JSON.parse(JSON.stringify(props.item)),
      repeat: rule.value ? JSON.parse(JSON.stringify(rule.value.repeat)) : null,
      until: rule.value?.until,
    }
  : {
      group: props.group, title: '', categoryId: '', placeId: otherPlace().id, amount: 0, date: initialDate(), done: false,
      direction: has(props.group, 'direction') ? 'deposit' : undefined, repeat: null,
    }
const draft = reactive<Draft>(JSON.parse(JSON.stringify(original)))
const amountSet = ref(!!props.item)
const amountValid = ref(true)
const tried = ref(false)
const ask = ref<null | 'save' | 'delete' | 'stop'>(null)
const everyMonth = ref(false)

const id = useId()
const f = (name: string) => `${id}-${name}`
const amountRef = ref<InstanceType<typeof AmountInput>>()
const root = ref<HTMLElement>()
onMounted(() => (root.value?.querySelector(`#${CSS.escape(f('title'))}`) as HTMLInputElement | null)?.focus())

const draftMonth = computed(() => monthOf(draft.date || props.month))
const categoryOptions = computed(() =>
  categoriesFor(props.group, draftMonth.value)
    .concat(budget.value.categories.filter((c) => c.id === draft.categoryId && c.month && c.month !== draftMonth.value))
    .map((c) => ({ id: c.id, label: c.name, hint: c.month ? t('picker.oneMonth', { month: monthLong(c.month) }) : undefined })),
)
// the item's own place stays in the list even when the place is no longer marked for this group (Settings › Places)
const placeOptions = computed(() =>
  placesFor(props.group)
    .concat(budget.value.places.filter((p) => p.id === draft.placeId && !p.other && !p.groups.includes(props.group)))
    .map((p) => ({ id: p.id, label: p.name })),
)
const goalOptions = computed(() => budget.value.goals.map((g) => ({ id: g.id, label: g.name })))
const inflow = computed(() => isInflow(draft))
const way = computed(() => (inflow.value ? 'in' : 'out'))

const errors = computed(() => {
  const e: Record<string, string> = {}
  if (!draft.title.trim()) e.title = t('form.required', { field: t('form.title') })
  if (!draft.categoryId) e.category = t('form.required', { field: t('form.category') })
  if (!amountValid.value) e.amount = t('form.invalidAmount')
  else if (!amountSet.value) e.amount = t('form.required', { field: t('form.amount') })
  if (!draft.date) e.date = t('form.required', { field: t('form.date') })
  return e
})
const firstError = computed(() => Object.values(errors.value)[0])

function onAmount(v: { amount: number | null; formula?: string; valid: boolean }) {
  amountValid.value = v.valid
  amountSet.value = v.amount !== null
  if (v.valid) {
    draft.amount = v.amount ?? 0
    draft.formula = v.formula
  }
}
function onAddCategory(name: string) {
  const c = addCategory(props.group, name, everyMonth.value ? undefined : draftMonth.value)
  draft.categoryId = c.id
}
function onAddPlace(name: string) {
  draft.placeId = addPlace(props.group, name).id
}
function onAddGoal(name: string) {
  draft.goalId = addGoal(name).id
}

const changed = () => JSON.stringify({ ...draft }) !== JSON.stringify({ ...original })

function save() {
  amountRef.value?.commit()
  tried.value = true
  if (firstError.value) {
    nextTick(() => (root.value?.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
    return
  }
  if (!props.item) {
    addItem(draft)
    emit('saved', true)
    return
  }
  if (!changed()) return emit('close')
  if (rule.value) {
    ask.value = draft.repeat ? 'save' : 'stop'
    return
  }
  finish('one')
}
function finish(scope: Scope) {
  if (!props.item) return
  if (ask.value === 'delete') return remove(scope)
  updateItem(props.item.id, draft, scope)
  ask.value = null
  emit('saved', false)
}
function askDelete() {
  if (rule.value) ask.value = 'delete'
  else remove('one')
}
function remove(scope: Scope) {
  if (!props.item) return
  const title = props.item.title
  deleteItem(props.item.id, scope)
  ask.value = null
  emit('close')
  showToast(t(scope === 'future' ? 'toast.deletedMany' : 'toast.deleted', { title }), { label: t('toast.undo'), run: undo })
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    if (ask.value) ask.value = null
    else emit('close')
  } else if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement && e.shiftKey) && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLSelectElement && e.altKey)) {
    e.preventDefault()
    if (!ask.value) save()
  }
}
const askText = computed(() => t(ask.value === 'delete' ? 'form.deleteAsk' : ask.value === 'stop' ? 'form.stopAsk' : 'form.repeatsAsk'))
const label = 'text-muted-foreground text-xs font-medium'
// Fallback for browsers without CSS field-sizing: set the height to the text.
function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + 2 + 'px'
}
const grow = (e: Event) => fit(e.target as HTMLTextAreaElement)
const growAll = (v: { el: unknown }) => v.el instanceof HTMLTextAreaElement && fit(v.el)
</script>

<template>
  <div
    ref="root"
    role="group"
    :aria-label="item ? t('form.editItem', { title: item.title }) : t('form.newItem', { group: t(`groups.${group}`) })"
    class="bg-muted/50 border-ring/40 @container space-y-3 rounded-md border p-3"
    @keydown="onKey"
  >
    <!-- one grid for all fields, columns follow the form's own width (owner, 6 Dec 2026), Note always the widest (full line):
         2 columns (phones): Title / Amount Date / Category Place / Status Goal / Note
         3 columns (from 512 px): Title Title Amount / Date Category Place / Status Goal Goal / Note
         4 columns (from 768 px): Title Title Amount Date / Category Place Status Goal / Note
         Savings have no Status: Goal takes its place. -->
    <div class="grid grid-cols-2 gap-x-3 gap-y-2 @lg:grid-cols-3 @3xl:grid-cols-4">
      <div v-if="has(group, 'direction')" class="col-span-full flex flex-col gap-1">
        <span :class="label" :id="f('dir')">{{ t('direction.label') }}</span>
        <div class="flex gap-1" role="radiogroup" :aria-labelledby="f('dir')">
          <button
            v-for="d in (['deposit', 'withdrawal'] as const)"
            :key="d"
            type="button"
            role="radio"
            :aria-checked="draft.direction === d"
            class="border-input aria-checked:bg-primary aria-checked:text-primary-foreground aria-checked:border-primary focus-visible:ring-ring/50 h-8 rounded-md border px-3 text-sm outline-none focus-visible:ring-3"
            @click="draft.direction = d"
          >
            {{ t(`direction.${d}`) }}
          </button>
        </div>
        <!-- a withdrawal used for everyday spending: off by default; when on, the Income tile shows a calm warning (owner, 6 Dec 2026) -->
        <label v-if="draft.direction === 'withdrawal'" class="mt-1 flex w-fit items-center gap-2 text-sm">
          <Switch :model-value="draft.purpose === 'everyday'" size="sm" @update:model-value="draft.purpose = $event ? 'everyday' : 'planned'" />
          <span>{{ t('purpose.everyday') }}</span>
        </label>
      </div>
      <div class="col-span-2 flex flex-col gap-1">
        <label :for="f('title')" :class="label">{{ t('form.title') }}</label>
        <Input
          :id="f('title')"
          v-model="draft.title"
          autocomplete="off"
          :placeholder="t(`form.titlePlaceholder.${group}`)"
          :aria-invalid="(tried && !!errors.title) || undefined"
        />
      </div>
      <div class="flex flex-col gap-1">
        <label :for="f('amount')" :class="label">{{ t('form.amount') }}</label>
        <AmountInput
          :id="f('amount')"
          ref="amountRef"
          :amount="amountSet ? draft.amount : null"
          :formula="draft.formula"
          :invalid="tried && !!errors.amount"
          :describedby="f('amount-hint')"
          @change="onAmount"
        />
      </div>
      <div class="flex flex-col gap-1">
        <label :for="f('date')" :class="label">{{ t('form.date') }}</label>
        <DateInput :id="f('date')" v-model="draft.date" :aria-invalid="(tried && !!errors.date) || undefined" />
      </div>
      <div class="flex flex-col gap-1">
        <label :for="f('category')" :class="label">{{ t('form.category') }}</label>
        <Picker
          :id="f('category')"
          v-model="draft.categoryId"
          :options="categoryOptions"
          :placeholder="t('picker.search')"
          :invalid="tried && !!errors.category"
          can-add
          @add="onAddCategory"
        >
          <template #addOptions>
            <label class="flex items-center gap-2 text-sm">
              <Switch v-model="everyMonth" size="sm" />
              <span>
                {{ t('picker.everyMonth') }}
                <span v-if="!everyMonth" class="text-muted-foreground block text-xs">{{ t('picker.everyMonthHint', { month: monthLong(draftMonth) }) }}</span>
              </span>
            </label>
          </template>
        </Picker>
      </div>
      <div class="flex flex-col gap-1">
        <label :for="f('place')" :class="label">{{ t('form.place') }}</label>
        <Picker :id="f('place')" v-model="draft.placeId" :options="placeOptions" :placeholder="t('picker.search')" can-add @add="onAddPlace" />
      </div>
      <div v-if="has(group, 'status')" class="flex flex-col gap-1">
        <label :for="f('status')" :class="label">{{ t('form.status') }}</label>
        <NativeSelect :id="f('status')" :model-value="draft.done ? 'done' : 'open'" class="w-full" @update:model-value="draft.done = $event === 'done'">
          <option value="open">{{ t(`status.open.${way}`) }}</option>
          <option value="done">{{ t(`status.done.${way}`) }}</option>
        </NativeSelect>
      </div>
      <div class="flex flex-col gap-1" :class="has(group, 'status') ? '@lg:col-span-2 @3xl:col-span-1' : 'col-span-2 @lg:col-span-3 @3xl:col-span-2'">
        <label :for="f('goal')" :class="label">{{ t('form.goal') }}</label>
        <Picker :id="f('goal')" v-model="draft.goalId" :options="goalOptions" :none-label="t('form.none')" can-add @add="onAddGoal" />
      </div>
      <div class="col-span-full flex flex-col gap-1">
        <label :for="f('note')" :class="label">{{ t('form.note') }}</label>
        <!-- grows with its text (one line when empty); Shift+Enter adds a line -->
        <Textarea
          :id="f('note')"
          v-model="draft.note"
          rows="1"
          class="min-h-9 resize-none py-1.5"
          :placeholder="t('form.notePlaceholder')"
          :aria-describedby="f('note-hint')"
          @input="grow"
          @vue:mounted="growAll"
        />
        <span :id="f('note-hint')" class="sr-only">{{ t('form.noteHint') }}</span>
      </div>
    </div>
    <p :id="f('amount-hint')" class="sr-only">{{ t('form.amountHint') }}</p>

    <RepeatEditor v-model:repeat="draft.repeat" v-model:until="draft.until" :start="draft.date || today()" />

    <p v-if="tried && firstError" class="text-destructive text-sm" role="alert">{{ firstError }}</p>
    <p v-else-if="!amountValid" class="text-destructive text-sm" role="alert">{{ t('form.invalidAmount') }}</p>

    <div v-if="ask" class="bg-card flex flex-wrap items-center gap-2 rounded-md border p-2" role="alert">
      <span class="mr-auto text-sm font-medium">{{ askText }}</span>
      <Button size="sm" :variant="ask === 'delete' ? 'destructive' : 'outline'" @click="finish('one')">{{ t('form.onlyThis') }}</Button>
      <Button size="sm" :variant="ask === 'delete' ? 'destructive' : 'default'" @click="finish('future')">{{ t('form.thisAndFuture') }}</Button>
      <Button size="sm" variant="ghost" @click="ask = null">{{ t('form.cancel') }}</Button>
    </div>

    <div v-else class="flex flex-wrap items-center gap-2">
      <Button v-if="item" variant="ghost" size="sm" class="text-destructive hover:text-destructive" @click="askDelete">
        <Trash2Icon data-icon="inline-start" />
        {{ t('form.delete') }}
      </Button>
      <span class="text-muted-foreground ml-auto hidden text-xs lg:inline">{{ t('form.keys') }}</span>
      <Button variant="outline" size="sm" class="max-lg:ml-auto" @click="emit('close')">{{ t('form.cancel') }}</Button>
      <Button size="sm" @click="save">{{ t('form.save') }}</Button>
    </div>
  </div>
</template>
