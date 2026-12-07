<script setup lang="ts">
// The window for deleting a category, place or goal that items use (one of the few windows; owner, 6 Dec 2026):
// "12 items use “Groceries”. Move them to: [Other ▾]" with Cancel / Delete & move. No item is deleted.
import { ref, watch, useId } from 'vue'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { t } from '@/i18n'

export interface MoveRequest {
  title: string
  name: string
  items: number
  rules: number
  extra?: string
  plan?: string // label of the "Also move its plan" checkbox (categories with a plan); on by default
  options: { value: string; label: string }[]
  preset: string
  confirm: string
  run: (to: string, movePlan: boolean) => void
}
const props = defineProps<{ request: MoveRequest | null }>()
const emit = defineEmits<{ close: [] }>()
const to = ref('')
const movePlan = ref(true)
const selectId = useId()
const planId = useId()
watch(() => props.request, (r) => { if (r) { to.value = r.preset; movePlan.value = true } }, { immediate: true })
</script>

<template>
  <AlertDialog :open="!!request" @update:open="(v) => !v && emit('close')">
    <AlertDialogContent v-if="request">
      <AlertDialogHeader>
        <AlertDialogTitle class="break-words">{{ request.title }}</AlertDialogTitle>
        <AlertDialogDescription class="space-y-1">
          <span v-if="!request.items && !request.rules" class="block">{{ t('settings.move.planOnly', { name: request.name }) }}</span>
          <span v-else-if="!request.items" class="block">{{ t('settings.move.rulesOnly', { name: request.name }) }}</span>
          <span v-else class="block">{{ request.items === 1 ? t('settings.move.usedOne', { name: request.name }) : t('settings.move.used', { n: request.items, name: request.name }) }}</span>
          <span v-if="request.rules && request.items" class="block">{{ t('settings.move.rules') }}</span>
          <span v-if="request.extra" class="block">{{ request.extra }}</span>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div class="grid gap-1.5">
        <label :for="selectId" class="text-sm font-medium">{{ request.items || request.rules ? t('settings.move.to') : t('settings.move.planTo') }}</label>
        <NativeSelect :id="selectId" v-model="to" class="w-full">
          <NativeSelectOption v-for="o in request.options" :key="o.value" :value="o.value">{{ o.label }}</NativeSelectOption>
        </NativeSelect>
        <label v-if="request.plan && (request.items || request.rules)" :for="planId" class="mt-1 flex items-center gap-2 text-sm">
          <Checkbox :id="planId" :model-value="movePlan" @update:model-value="(v) => (movePlan = v === true)" />
          {{ request.plan }}
        </label>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel>{{ t('settings.cancel') }}</AlertDialogCancel>
        <AlertDialogAction variant="destructive" @click="request.run(to, movePlan || !(request.items || request.rules))">{{ request.confirm }}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
