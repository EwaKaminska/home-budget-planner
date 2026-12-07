<script setup lang="ts">
// A short explanation on an amount (owner, 6 Dec 2026): hover or keyboard focus on computers, a tap on phones
// (a tooltip alone never opens on touch). The amount is a quiet button; the text is also read by screen readers.
import { ref } from 'vue'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

defineProps<{ text: string }>()
const open = ref(false)
let touched = false
let wasOpen = false // a tap closes the tooltip on pointerdown before the click, so remember how it was
function onPointerDown(e: PointerEvent) {
  touched = e.pointerType !== 'mouse'
  wasOpen = open.value
}
function onClick() {
  if (touched) open.value = !wasOpen
}
</script>

<template>
  <Tooltip :open="open" :delay-duration="200" @update:open="(v: boolean) => (open = v)">
    <TooltipTrigger as-child>
      <button
        type="button"
        class="focus-visible:ring-ring/50 cursor-default rounded-sm outline-none focus-visible:ring-3"
        @pointerdown="onPointerDown"
        @click.prevent="onClick"
      >
        <slot />
        <span class="sr-only"> ({{ text }})</span>
      </button>
    </TooltipTrigger>
    <TooltipContent @pointer-down-outside="open = false">{{ text }}</TooltipContent>
  </Tooltip>
</template>
