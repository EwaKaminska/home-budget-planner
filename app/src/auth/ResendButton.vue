<script setup lang="ts">
// "Send the email again", then a 30 s wait before it can be sent again. A server problem (e.g. too many emails) shows under it.
import { onBeforeUnmount, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { t } from '@/i18n'
import type { Problem } from '@/budget/account'

const props = defineProps<{ send: () => Promise<Problem | void> }>()
const left = ref(0)
const busy = ref(false)
const status = ref('')
const failed = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => clearInterval(timer))
async function send() {
  busy.value = true
  status.value = ''
  const problem = await props.send()
  busy.value = false
  failed.value = !!problem
  status.value = problem ? problem.message : t('auth.resent')
  if (problem) return
  left.value = 30
  timer = setInterval(() => {
    left.value -= 1
    if (left.value <= 0) clearInterval(timer)
  }, 1000)
}
</script>

<template>
  <div class="grid gap-2">
    <Button type="button" variant="outline" size="lg" class="h-11 w-full" :disabled="left > 0 || busy" @click="send">
      {{ busy ? t('auth.sending') : left > 0 ? t('auth.resendIn', { s: left }) : t('auth.resend') }}
    </Button>
    <p role="status" class="text-sm" :class="failed ? 'text-destructive' : 'text-muted-foreground'">{{ status }}</p>
  </div>
</template>
