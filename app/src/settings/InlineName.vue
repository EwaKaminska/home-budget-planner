<script setup lang="ts">
// A name you can change in place (Settings lists): a click on the name or on the pencil opens a field;
// Enter or leaving the field saves, Esc cancels. Names wrap, never cut (also on phones).
// A built-in value (the "Other" category or place) shows its name only.
import { nextTick, ref, useId } from 'vue'
import { Input } from '@/components/ui/input'
import { t } from '@/i18n'

const props = defineProps<{ name: string; locked?: boolean; check: (name: string) => string | undefined }>()
const emit = defineEmits<{ save: [name: string] }>()

const editing = ref(false)
const text = ref('')
const error = ref('')
const id = useId()
const errId = useId()
function start() {
  if (props.locked) return
  text.value = props.name
  error.value = ''
  editing.value = true
  nextTick(() => (document.getElementById(id) as HTMLInputElement | null)?.select())
}
defineExpose({ start })
function save() {
  if (!editing.value) return
  const name = text.value.trim()
  if (name === props.name) return void (editing.value = false)
  const bad = !name ? t('settings.nameEmpty') : props.check(name)
  if (bad) return void (error.value = bad)
  emit('save', name)
  editing.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter') { e.preventDefault(); save() }
  if (e.key === 'Escape') { e.preventDefault(); editing.value = false }
}
</script>

<template>
  <div v-if="editing" class="min-w-0">
    <Input
      :id="id"
      v-model="text"
      class="h-8"
      :aria-label="t('settings.name')"
      :aria-invalid="!!error || undefined"
      :aria-describedby="error ? errId : undefined"
      @keydown="onKey"
      @blur="save"
    />
    <p v-if="error" :id="errId" class="text-destructive mt-1 text-xs">{{ error }}</p>
  </div>
  <span v-else-if="locked" class="min-w-0 py-1 break-words" :title="t('settings.builtIn')">{{ name }}</span>
  <button
    v-else
    type="button"
    class="hover:bg-muted focus-visible:ring-ring/50 -mx-1 min-w-0 rounded-sm px-1 py-1 text-left break-words outline-none focus-visible:ring-3"
    :aria-label="t('settings.rename', { name })"
    @click="start"
  >
    {{ name }}
  </button>
</template>
