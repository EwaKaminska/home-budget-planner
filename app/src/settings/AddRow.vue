<script setup lang="ts">
// "+ Add …" at the bottom of a Settings list: a quiet gray button that opens a name field in place.
// Enter adds and keeps the field open for the next one; Esc or Cancel closes it.
import { nextTick, ref, useId } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PlusIcon } from '@/components/icons'
import { t } from '@/i18n'

const props = defineProps<{ label: string; fieldLabel: string; check: (name: string) => string | undefined }>()
const emit = defineEmits<{ add: [name: string] }>()
const open = ref(false)
const text = ref('')
const error = ref('')
const id = useId()
const errId = useId()
function show() {
  open.value = true
  text.value = ''
  error.value = ''
  nextTick(() => document.getElementById(id)?.focus())
}
function add() {
  const name = text.value.trim()
  const bad = !name ? t('settings.nameEmpty') : props.check(name)
  if (bad) return void (error.value = bad)
  emit('add', name)
  text.value = ''
  error.value = ''
  nextTick(() => document.getElementById(id)?.focus())
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') { e.preventDefault(); add() }
  if (e.key === 'Escape') { e.preventDefault(); open.value = false }
}
</script>

<template>
  <div v-if="open" class="bg-muted/40 rounded-md p-2">
    <label :for="id" class="text-muted-foreground mb-1 block text-xs font-medium">{{ fieldLabel }}</label>
    <div class="flex flex-wrap items-start gap-2">
      <div class="min-w-40 flex-1">
        <Input
          :id="id"
          v-model="text"
          class="h-8"
          :aria-invalid="!!error || undefined"
          :aria-describedby="error ? errId : undefined"
          @keydown="onKey"
        />
        <p v-if="error" :id="errId" class="text-destructive mt-1 text-xs">{{ error }}</p>
      </div>
      <Button size="sm" @click="add">{{ t('settings.add') }}</Button>
      <Button size="sm" variant="ghost" @click="open = false">{{ t('settings.cancel') }}</Button>
    </div>
    <slot />
  </div>
  <div v-else class="flex justify-end">
    <button
      type="button"
      class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-2 rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-3"
      @click="show"
    >
      <PlusIcon class="size-4" aria-hidden="true" />
      {{ label }}
    </button>
  </div>
</template>
