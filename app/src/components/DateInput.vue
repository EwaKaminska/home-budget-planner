<script setup lang="ts">
// A date field with our own calendar icon (Lucide), the same on every device: phones show no icon of their own
// and give the native field a fixed width that sticks out of the frame (owner, 13 Dec 2026).
// The whole field opens the browser's calendar (style.css stretches the native picker button over it).
// `class` sets the width of the field, `input-class` the field itself (e.g. its height); every other attribute and listener (id, min, aria-*, @change, @blur…) goes to the <input>.
import type { HTMLAttributes } from 'vue'
import { Input } from '@/components/ui/input'
import { CalendarIcon } from '@/components/icons'
import { cn } from '@/lib/utils'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ class?: HTMLAttributes['class']; inputClass?: HTMLAttributes['class'] }>()
const model = defineModel<string | number>()
</script>

<template>
  <div :class="cn('relative w-full min-w-0', props.class)">
    <Input v-bind="$attrs" v-model="model" type="date" :class="cn('pr-8', props.inputClass)" />
    <CalendarIcon data-date-icon aria-hidden="true" class="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" />
  </div>
</template>
