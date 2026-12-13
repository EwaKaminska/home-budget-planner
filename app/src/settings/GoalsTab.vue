<script setup lang="ts">
// Settings › Goals (owner, 6 Dec 2026): name, optional target and deadline; shows "Saved X" (Savings deposits −
// withdrawals with this goal, done only) and "Spent Y" (money that went out with it), over all months.
// A bar shows saved / target when a target is set. Deleting a goal that items use asks in a window: move to another
// goal or keep no goal; amounts never change.
import { computed, nextTick, ref } from 'vue'
import { Button } from '@/components/ui/button'
import DateInput from '@/components/DateInput.vue'
import { PencilIcon, Trash2Icon, XIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Goal } from '@/budget/types'
import { addGoal, budget, deleteGoal, goalNameTaken, goalProgress, prefs, undo, updateGoal, usage } from '@/budget/store'
import { formatMoney } from '@/budget/money'
import { dateLong } from '@/budget/dates'
import InlineName from './InlineName.vue'
import InlineAmount from './InlineAmount.vue'
import AddRow from './AddRow.vue'
import MoveDialog from './MoveDialog.vue'
import type { MoveRequest } from './MoveDialog.vue'

const goals = computed(() =>
  [...budget.value.goals]
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.name.localeCompare(b.name))
    .map((g) => ({ goal: g, ...goalProgress(g.id) })),
)
const names = ref<Record<string, InstanceType<typeof InlineName> | null>>({})
const request = ref<MoveRequest | null>(null)
const money = (v: number) => formatMoney(v, prefs.currency, { short: true })
const check = (exceptId?: string) => (name: string) => (goalNameTaken(name, exceptId) ? t('settings.nameTaken', { name }) : undefined)
const pct = (saved: number, target?: number) => (target ? Math.max(0, Math.min(100, (saved / target) * 100)) : 0)

// deadline: a date field in place
const editingDate = ref<string | null>(null)
function editDate(g: Goal) {
  editingDate.value = g.id
  nextTick(() => (document.getElementById(`deadline-${g.id}`) as HTMLInputElement | null)?.focus())
}
function saveDate(g: Goal, e: Event) {
  const v = (e.target as HTMLInputElement).value
  updateGoal(g.id, { deadline: v || undefined })
  editingDate.value = null
}

function remove(g: Goal) {
  const use = usage('goalId', g.id)
  if (!use.items && !use.rules) {
    deleteGoal(g.id)
    showToast(t('settings.deleted', { name: g.name }), { label: t('toast.undo'), run: undo })
    return
  }
  const others = budget.value.goals.filter((x) => x.id !== g.id).sort((a, b) => a.name.localeCompare(b.name))
  request.value = {
    title: t('settings.goals.deleteTitle', { name: g.name }),
    name: g.name,
    items: use.items,
    rules: use.rules,
    options: [{ value: '', label: t('settings.move.noGoal') }, ...others.map((x) => ({ value: x.id, label: x.name }))],
    preset: '',
    confirm: t('settings.move.confirmGoal'),
    run: (to) => {
      deleteGoal(g.id, to || undefined)
      const text = to
        ? t('settings.deletedMoved', { name: g.name, n: use.items, to: others.find((x) => x.id === to)!.name })
        : t('settings.deletedCleared', { name: g.name, n: use.items })
      showToast(text, { label: t('toast.undo'), run: undo })
    },
  }
}
</script>

<template>
  <div class="flex max-w-4xl flex-col gap-4">
    <p class="text-muted-foreground max-w-prose text-sm">{{ t('settings.goals.intro') }}</p>
    <section class="bg-card text-card-foreground rounded-lg border p-2">
      <p v-if="!goals.length" class="text-muted-foreground px-2 py-2 text-sm">{{ t('settings.goals.none') }}</p>
      <ul class="divide-border/50 divide-y">
        <li v-for="{ goal: g, saved, spent } in goals" :key="g.id" class="px-2 py-2.5 text-sm">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="flex min-w-0 flex-1 basis-40 font-medium">
              <InlineName :ref="(el) => (names[g.id] = el as InstanceType<typeof InlineName> | null)" :name="g.name" :check="check(g.id)" @save="(n) => updateGoal(g.id, { name: n })" />
            </span>
            <span class="flex items-center gap-1">
              <span class="text-muted-foreground text-xs">{{ t('settings.goals.target') }}</span>
              <InlineAmount :value="g.target" :label="t('settings.goals.editTarget', { name: g.name })" :empty="t('settings.goals.setTarget')" @save="(v) => updateGoal(g.id, { target: v })" />
            </span>
            <span class="flex items-center gap-1">
              <span class="text-muted-foreground text-xs">{{ t('settings.goals.deadline') }}</span>
              <DateInput
                v-if="editingDate === g.id"
                :id="`deadline-${g.id}`"
                class="w-40"
                input-class="h-8"
                :default-value="g.deadline"
                :aria-label="t('settings.goals.editDeadline', { name: g.name })"
                @change="saveDate(g, $event)"
                @blur="editingDate = null"
                @keydown.esc.prevent="editingDate = null"
              />
              <template v-else>
                <button
                  type="button"
                  class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1 py-1 underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-3"
                  :aria-label="t('settings.goals.editDeadline', { name: g.name })"
                  @click="editDate(g)"
                >
                  {{ g.deadline ? dateLong(g.deadline) : t('settings.goals.setDeadline') }}
                </button>
                <Button v-if="g.deadline" variant="ghost" size="icon-xs" class="text-muted-foreground" :aria-label="t('settings.goals.clearDeadline')" @click="updateGoal(g.id, { deadline: undefined })"><XIcon /></Button>
              </template>
            </span>
            <span class="flex">
              <Button variant="ghost" size="icon-sm" class="text-muted-foreground" :aria-label="t('settings.rename', { name: g.name })" @click="names[g.id]?.start()"><PencilIcon /></Button>
              <Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:text-destructive" :aria-label="t('settings.delete', { name: g.name })" @click="remove(g)"><Trash2Icon /></Button>
            </span>
          </div>
          <!-- progress: saved (of target) and spent -->
          <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <div
              v-if="g.target"
              class="bg-muted h-1.5 w-full max-w-60 overflow-hidden rounded-full"
              role="img"
              :aria-label="t('settings.goals.progress', { name: g.name, saved: money(saved), target: money(g.target) })"
            >
              <div class="bg-savings h-full rounded-full" :style="{ width: pct(saved, g.target) + '%' }" />
            </div>
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ g.target ? t('settings.goals.savedOf', { amount: money(saved), target: money(g.target) }) : t('settings.goals.saved', { amount: money(saved) }) }}
              · {{ t('settings.goals.spent', { amount: money(spent) }) }}
            </span>
          </div>
        </li>
      </ul>
      <AddRow class="mt-1" :label="t('settings.goals.add')" :field-label="t('settings.goals.newName')" :check="check()" @add="(n) => addGoal(n)" />
    </section>
    <MoveDialog :request="request" @close="request = null" />
  </div>
</template>
