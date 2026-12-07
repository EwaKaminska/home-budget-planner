<script setup lang="ts">
// A saved item: date, title, category, place, amount, status. Goal, note and repeat show as small icons;
// hovering those icons shows them in a small preview (only the icons, so the Edit/Delete icons never show it). Clicking the row opens the form in its place.
// At the end: Edit and Delete icons. Delete is at once with Undo; a repeating item first asks "Only this one / This and all future ones" in the row.
// Phones (owner, 6 Dec 2026): no Edit/Delete icons (a tap on the row opens the form, which has Delete); line 1 = title
// (wraps, never cut) + amount, line 2 = date · category · place (wraps); the status circle on the right over both lines.
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CircleCheckIcon, CircleIcon, FlagIcon, PencilIcon, RepeatIcon, StickyNoteIcon, Trash2Icon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Item } from '@/budget/types'
import { has, isInflow } from '@/budget/types'
import { categoryById, deleteItem, goalById, placeById, prefs, ruleById, undo } from '@/budget/store'
import type { Scope } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { dateNumeric } from '@/budget/dates'
import { describeRepeat } from '@/budget/recurrence'
import { itemCols } from './itemCols'

const props = defineProps<{ item: Item }>()
const emit = defineEmits<{ edit: []; toggle: [] }>()

const way = computed(() => (isInflow(props.item) ? 'in' : 'out'))
const category = computed(() => categoryById(props.item.categoryId)?.name ?? '')
const place = computed(() => placeById(props.item.placeId))
const goal = computed(() => goalById(props.item.goalId)?.name)
const rule = computed(() => ruleById(props.item.ruleId))
const repeatText = computed(() => (rule.value ? describeRepeat(rule.value.repeat, rule.value.start, rule.value.until) : ''))
const extras = computed(() => !!(goal.value || props.item.note || rule.value))
const amount = computed(() => formatMoney(props.item.amount, prefs.currency, { symbol: false }))
const withdrawal = computed(() => props.item.group === 'savings' && props.item.direction === 'withdrawal')
const showPlace = computed(() => place.value && !place.value.other)

const asking = ref(false) // repeating item: which ones to delete
function onDelete() {
  if (rule.value) asking.value = true
  else remove('one')
}
function remove(scope: Scope) {
  const title = props.item.title
  asking.value = false
  deleteItem(props.item.id, scope)
  showToast(t(scope === 'future' ? 'toast.deletedMany' : 'toast.deleted', { title }), { label: t('toast.undo'), run: undo })
}
const iconBtn =
  'text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 relative z-10 inline-flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-3'
</script>

<template>
  <div
    v-if="asking"
    class="bg-muted/60 flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5"
    role="alert"
    @keydown.esc.prevent="asking = false"
  >
    <span class="text-sm"><span class="font-medium">{{ item.title }}</span> · {{ t('form.deleteAsk') }}</span>
    <Button size="sm" variant="destructive" @click="remove('one')">{{ t('form.onlyThis') }}</Button>
    <Button size="sm" variant="destructive" @click="remove('future')">{{ t('form.thisAndFuture') }}</Button>
    <Button size="sm" variant="ghost" @click="asking = false">{{ t('form.cancel') }}</Button>
  </div>
  <div
    v-else
    data-tour="row"
    :data-repeat="rule ? 'yes' : undefined"
    :data-open="has(item.group, 'status') && !item.done ? 'yes' : undefined"
        :class="['group/row hover:bg-muted/60 focus-within:bg-muted/60 relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-2 md:py-1.5', itemCols]"
      >
        <span class="text-muted-foreground hidden text-sm tabular-nums md:block">{{ dateNumeric(item.date) }}</span>

        <div class="order-1 flex min-w-0 items-center gap-1.5 md:order-none">
          <button
            type="button"
            class="min-w-0 text-left text-sm font-medium break-words outline-none md:truncate after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            :aria-label="t('row.open', { title: item.title })"
            @click="emit('edit')"
          >
            {{ item.title }}
          </button>
          <Tooltip v-if="extras" :delay-duration="200">
            <TooltipTrigger as-child>
              <span class="text-muted-foreground relative z-10 flex shrink-0 cursor-default items-center gap-1 p-0.5">
                <FlagIcon v-if="goal" class="size-3.5" :aria-label="t('row.hasGoal', { goal })" role="img" />
                <StickyNoteIcon v-if="item.note" class="size-3.5" :aria-label="t('row.hasNote', { note: item.note })" role="img" />
                <RepeatIcon v-if="rule" class="size-3.5" :aria-label="t('row.repeats', { rule: repeatText })" role="img" />
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" align="start" class="flex-col items-start gap-1 text-left">
              <span v-if="goal" class="flex items-center gap-1.5"><FlagIcon class="size-3.5" aria-hidden="true" />{{ goal }}</span>
              <span v-if="item.note" class="flex items-center gap-1.5"><StickyNoteIcon class="size-3.5" aria-hidden="true" />{{ item.note }}</span>
              <span v-if="rule" class="flex items-center gap-1.5"><RepeatIcon class="size-3.5" aria-hidden="true" />{{ repeatText }}</span>
            </TooltipContent>
          </Tooltip>
        </div>

        <!-- columns: Title / Place / Category (owner, 6 Dec 2026) -->
        <span class="text-muted-foreground hidden truncate text-xs md:block">{{ place?.name }}</span>
        <span class="text-muted-foreground order-3 col-span-2 text-xs leading-6 md:order-none md:col-span-1 md:truncate md:text-sm md:leading-normal">
          <span class="tabular-nums md:hidden">{{ dateNumeric(item.date) }} · </span>
          <!-- category in a small gray chip (owner, 6 Dec 2026; neutral, no color) -->
          <span class="bg-muted text-foreground/80 inline-block max-w-full rounded-sm px-1.5 py-0.5 align-middle text-xs md:truncate">{{ category }}</span>
          <span v-if="showPlace" class="md:hidden"> · {{ place!.name }}</span>
        </span>

        <!-- Savings: a withdrawal takes money out of savings, so it shows as a quieter minus -->
        <span class="order-2 text-right text-sm font-medium tabular-nums md:order-none" :class="withdrawal && 'text-muted-foreground'">
          {{ withdrawal ? '−' : '' }}{{ amount }}
        </span>

        <!-- Status as an icon only: empty circle = To pay / Expected, green check = Paid / Received. Savings have no status. -->
        <span v-if="!has(item.group, 'status')" class="hidden md:block" />
        <button
          v-else
          type="button"
          :class="[iconBtn, 'col-start-3 row-span-2 row-start-1 justify-self-end md:col-auto md:row-auto md:row-span-1 md:justify-self-start']"
          :title="t(item.done ? `status.done.${way}` : `status.open.${way}`)"
          :aria-label="t(item.done ? `status.markOpen.${way}` : `status.markDone.${way}`, { title: item.title })"
          :aria-pressed="item.done"
          data-tour="status"
          @click.stop="emit('toggle')"
        >
          <CircleCheckIcon v-if="item.done" class="text-done size-5" aria-hidden="true" />
          <CircleIcon v-else class="size-5" aria-hidden="true" />
        </button>

        <!-- computers only: the last column -->
        <div class="hidden items-center justify-end md:flex">
          <button type="button" :class="iconBtn" :aria-label="t('row.open', { title: item.title })" @click.stop="emit('edit')">
            <PencilIcon class="size-4" aria-hidden="true" />
          </button>
          <button type="button" :class="[iconBtn, 'hover:text-destructive']" :aria-label="t('row.deleteItem', { title: item.title })" @click.stop="onDelete">
            <Trash2Icon class="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
</template>
