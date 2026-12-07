<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { XIcon } from '@/components/icons'
import { t } from '@/i18n'
import { closeToast, toasts } from './toast'

function run(id: number, action: () => void) {
  closeToast(id)
  action()
}
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
    <div
      v-for="toast in toasts"
      :key="toast.id"
      class="bg-foreground text-background pointer-events-auto flex max-w-md items-center gap-3 rounded-md py-2 pr-2 pl-4 text-sm shadow-lg"
    >
      <span class="min-w-0 flex-1">{{ toast.text }}</span>
      <button
        v-if="toast.action"
        type="button"
        class="hover:bg-background/15 focus-visible:ring-background/60 shrink-0 rounded-sm px-2 py-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2"
        @click="run(toast.id, toast.action.run)"
      >
        {{ toast.action.label }}
      </button>
      <Button variant="ghost" size="icon-xs" class="text-background hover:bg-background/15 hover:text-background shrink-0" @click="closeToast(toast.id)">
        <XIcon />
        <span class="sr-only">{{ t('toast.close') }}</span>
      </Button>
    </div>
  </div>
</template>
