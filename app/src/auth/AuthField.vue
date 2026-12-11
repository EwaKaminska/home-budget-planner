<script setup lang="ts">
// One field of a login screen: label always visible (design system "must fix"), optional link on the right of the label
// (Forgot password?), eye button for passwords, the password rules ticking off while typing, and the field's error.
// The error shows after the first try to send and then follows the typing, as in the prototype.
import { computed, ref } from 'vue'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EyeIcon, EyeOffIcon } from '@/components/icons'
import PasswordRules from '@/components/PasswordRules.vue'
import { t } from '@/i18n'

const props = defineProps<{
  id: string
  label: string
  type?: 'text' | 'email' | 'password'
  autocomplete: string
  check: (v: string) => string
  rules?: boolean
}>()
const value = defineModel<string>({ default: '' })
const shown = ref(false)
const error = ref('')
const input = ref<InstanceType<typeof Input>>()

const inputType = computed(() => (props.type === 'password' && shown.value ? 'text' : props.type ?? 'text'))
const describedBy = computed(() => [props.rules && `${props.id}-rules`, error.value && `${props.id}-error`].filter(Boolean).join(' ') || undefined)

function onInput() {
  if (error.value) error.value = props.check(value.value)
}
/** Checks the value, shows the problem, returns true when it's fine. */
function validate() {
  error.value = props.check(value.value)
  return !error.value
}
const focus = () => (input.value?.$el as HTMLInputElement | undefined)?.focus()
defineExpose({ validate, focus })
</script>

<template>
  <div class="grid gap-1.5">
    <div class="flex items-baseline justify-between gap-2">
      <Label :for="id">{{ label }}</Label>
      <slot name="aside" />
    </div>
    <div class="relative">
      <Input
        :id="id"
        ref="input"
        v-model="value"
        :type="inputType"
        :autocomplete="autocomplete"
        :aria-invalid="!!error || undefined"
        :aria-describedby="describedBy"
        :class="['h-11', type === 'password' && 'pr-11']"
        @input="onInput"
      />
      <button
        v-if="type === 'password'"
        type="button"
        class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md outline-none focus-visible:ring-3"
        :aria-pressed="shown"
        @click="shown = !shown"
      >
        <EyeOffIcon v-if="shown" class="size-4" aria-hidden="true" />
        <EyeIcon v-else class="size-4" aria-hidden="true" />
        <span class="sr-only">{{ shown ? t('auth.hidePassword') : t('auth.showPassword') }}</span>
      </button>
    </div>
    <PasswordRules v-if="rules" :id="`${id}-rules`" :value="value" />
    <p v-if="error" :id="`${id}-error`" class="text-destructive text-xs">{{ error }}</p>
  </div>
</template>
