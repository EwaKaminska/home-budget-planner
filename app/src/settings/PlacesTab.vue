<script setup lang="ts">
// Settings › Places (owner, 6 Dec 2026): one list; each place is marked for the groups where it can be picked.
// The built-in "Other" is in every group and can't be changed. Deleting a place that items use asks in a window.
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PencilIcon, Trash2Icon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import type { Group, Place } from '@/budget/types'
import { GROUPS } from '@/budget/types'
import { addPlaceIn, budget, deletePlace, placeNameTaken, renamePlace, setPlaceGroups, undo, usage } from '@/budget/store'
import InlineName from './InlineName.vue'
import AddRow from './AddRow.vue'
import MoveDialog from './MoveDialog.vue'
import type { MoveRequest } from './MoveDialog.vue'
import { byName } from './order'

const places = computed(() => byName(budget.value.places))
const names = ref<Record<string, InstanceType<typeof InlineName> | null>>({})
const request = ref<MoveRequest | null>(null)
const check = (exceptId?: string) => (name: string) => (placeNameTaken(name, exceptId) ? t('settings.nameTaken', { name }) : undefined)
// groups for a new place: all spending groups ticked, the person unticks what doesn't fit
const newGroups = ref<Group[]>(['expenses', 'bills', 'debt'])

function toggle(p: Place, g: Group, on: boolean) {
  const next = on ? [...p.groups, g] : p.groups.filter((x) => x !== g)
  if (!next.length) return showToast(t('settings.places.lastGroup'))
  setPlaceGroups(p.id, next)
}
function toggleNew(g: Group, on: boolean) {
  const next = on ? [...newGroups.value, g] : newGroups.value.filter((x) => x !== g)
  if (next.length) newGroups.value = next
}
function remove(p: Place) {
  const use = usage('placeId', p.id)
  if (!use.items && !use.rules) {
    deletePlace(p.id)
    showToast(t('settings.deleted', { name: p.name }), { label: t('toast.undo'), run: undo })
    return
  }
  const targets = places.value.filter((x) => x.id !== p.id)
  request.value = {
    title: t('settings.places.deleteTitle', { name: p.name }),
    name: p.name,
    items: use.items,
    rules: use.rules,
    options: targets.map((x) => ({ value: x.id, label: x.name })),
    preset: targets.find((x) => x.other)!.id,
    confirm: t('settings.move.confirm'),
    run: (to) => {
      deletePlace(p.id, to)
      showToast(t('settings.deletedMoved', { name: p.name, n: use.items, to: targets.find((x) => x.id === to)!.name }), { label: t('toast.undo'), run: undo })
    },
  }
}
const groupChecks = 'flex flex-wrap gap-x-4 gap-y-1.5'
</script>

<template>
  <div class="flex max-w-4xl flex-col gap-4">
    <p class="text-muted-foreground max-w-prose text-sm">{{ t('settings.places.intro') }}</p>
    <section class="bg-card text-card-foreground rounded-lg border p-2">
      <div class="text-muted-foreground hidden grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4.5rem] gap-x-4 px-2 py-1 text-xs md:grid" aria-hidden="true">
        <span>{{ t('settings.places.place') }}</span>
        <span>{{ t('settings.places.groups') }}</span>
        <span />
      </div>
      <ul class="divide-border/50 divide-y">
        <!-- phones: name + icons on the first line, the group ticks under it -->
        <li v-for="p in places" :key="p.id" class="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-4 gap-y-1 px-2 py-2 text-sm md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_4.5rem] md:py-1.5">
          <span class="flex min-w-0"><InlineName :ref="(el) => (names[p.id] = el as InstanceType<typeof InlineName> | null)" :name="p.name" :locked="p.other" :check="check(p.id)" @save="(n) => renamePlace(p.id, n)" /></span>
          <fieldset class="order-last col-span-full md:order-none md:col-span-1" :disabled="p.other">
            <legend class="sr-only">{{ t('settings.places.groupsOf', { name: p.name }) }}</legend>
            <div :class="groupChecks">
              <label v-for="g in GROUPS" :key="g" class="flex items-center gap-1.5 text-xs" :class="p.other && 'text-muted-foreground'">
                <Checkbox :model-value="p.other || p.groups.includes(g)" :disabled="p.other" @update:model-value="(v) => toggle(p, g, v === true)" />
                {{ t(`groups.${g}`) }}
              </label>
            </div>
          </fieldset>
          <span class="flex justify-end">
            <template v-if="!p.other">
              <Button variant="ghost" size="icon-sm" class="text-muted-foreground" :aria-label="t('settings.rename', { name: p.name })" @click="names[p.id]?.start()"><PencilIcon /></Button>
              <Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:text-destructive" :aria-label="t('settings.delete', { name: p.name })" @click="remove(p)"><Trash2Icon /></Button>
            </template>
          </span>
        </li>
      </ul>
      <AddRow class="mt-1" :label="t('settings.places.add')" :field-label="t('settings.places.newName')" :check="check()" @add="(n) => addPlaceIn(n, newGroups)">
        <fieldset class="mt-2">
          <legend class="text-muted-foreground mb-1 text-xs font-medium">{{ t('settings.places.groups') }}</legend>
          <div :class="groupChecks">
            <label v-for="g in GROUPS" :key="g" class="flex items-center gap-1.5 text-xs">
              <Checkbox :model-value="newGroups.includes(g)" @update:model-value="(v) => toggleNew(g, v === true)" />
              {{ t(`groups.${g}`) }}
            </label>
          </div>
        </fieldset>
      </AddRow>
    </section>
    <MoveDialog :request="request" @close="request = null" />
  </div>
</template>
