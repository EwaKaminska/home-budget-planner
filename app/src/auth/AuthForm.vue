<script setup lang="ts">
// A login screen form: checks its fields, then "sends" (a short wait with a busy label, nothing is sent until step 9).
// A server-side problem (wrong password, no connection…) shows in a red box on top of the form.
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { TriangleAlertIcon } from '@/components/icons'

interface FieldRef { validate: () => boolean; focus: () => void }
export interface Problem { message: string; action?: { label: string; run: () => void } }

const props = defineProps<{
  fields: Array<FieldRef | undefined>
  button: string
  busyLabel: string
  /** Called when every field is fine; return a problem to show it. */
  submit: () => Problem | void
}>()
const busy = ref(false)
const problem = ref<Problem | null>(null)
const box = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

function send() {
  if (busy.value) return
  problem.value = null
  const fields = props.fields.filter((f): f is FieldRef => !!f)
  const bad = fields.filter((f) => !f.validate())
  if (bad.length) return bad[0]!.focus()
  busy.value = true
  timer = setTimeout(async () => {
    busy.value = false
    problem.value = props.submit() ?? null
    if (problem.value) {
      await nextTick()
      box.value?.focus()
    }
  }, 600)
}
</script>

<template>
  <form class="grid gap-4" novalidate @submit.prevent="send">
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
    <Button type="submit" size="lg" class="h-11 w-full" :disabled="busy">{{ busy ? busyLabel : button }}</Button>
  </form>
</template>
