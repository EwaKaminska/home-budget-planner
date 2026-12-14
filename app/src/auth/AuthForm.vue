<script setup lang="ts">
// A login screen form: checks its fields, then sends (busy label while the server answers).
// A server-side problem (wrong password, no connection…) shows in a red box on top of the form.
import { nextTick, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { TriangleAlertIcon } from '@/components/icons'

interface FieldRef { validate: () => boolean; focus: () => void }
export type { Problem } from '@/budget/account'
import type { Problem } from '@/budget/account'

const props = defineProps<{
  fields: Array<FieldRef | undefined>
  button: string
  busyLabel: string
  /** Called when every field is fine; return a problem to show it. */
  submit: () => Promise<Problem | void> | Problem | void
}>()
const busy = ref(false)
const problem = ref<Problem | null>(null)
const box = ref<HTMLElement>()

async function send() {
  if (busy.value) return
  problem.value = null
  const fields = props.fields.filter((f): f is FieldRef => !!f)
  const bad = fields.filter((f) => !f.validate())
  if (bad.length) return bad[0]!.focus()
  busy.value = true
  try {
    problem.value = (await props.submit()) ?? null
  } finally {
    busy.value = false
  }
  if (problem.value) {
    await nextTick()
    box.value?.focus()
  }
}
</script>

<template>
  <form class="grid gap-6" novalidate @submit.prevent="send">
    <div
      v-if="problem"
      ref="box"
      role="alert"
      tabindex="-1"
      class="border-destructive/40 text-destructive bg-card flex gap-2 rounded-md border px-3 py-2.5 text-sm outline-none"
    >
      <TriangleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        {{ problem.message }}
        <button
          v-if="problem.action"
          type="button"
          class="text-foreground ml-1 font-medium underline underline-offset-4"
          @click="problem.action.run"
        >
          {{ problem.action.label }}
        </button>
      </p>
    </div>
    <slot />
    <Button type="submit" size="lg" class="mt-2 h-11 w-full" :disabled="busy">{{ busy ? busyLabel : button }}</Button>
  </form>
</template>
