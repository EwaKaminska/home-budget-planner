<script setup lang="ts">
// "Send the email again", then a 30 s wait before it can be sent again (prototype: nothing is sent).
import { onBeforeUnmount, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { t } from '@/i18n'

const left = ref(0)
const status = ref('')
let timer: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => clearInterval(timer))
function send() {
  status.value = t('auth.resent')
  left.value = 30
  timer = setInterval(() => {
    left.value -= 1
    if (left.value <= 0) clearInterval(timer)
  }, 1000)
}
</script>

<template>
  <div class="grid gap-2">
    <Button type="button" variant="outline" size="lg" class="h-11 w-full" :disabled="left > 0" @click="send">
      {{ left > 0 ? t('auth.resendIn', { s: left }) : t('auth.resend') }}
    </Button>
    <p role="status" class="text-muted-foreground text-sm">{{ status }}</p>
  </div>
</template>
