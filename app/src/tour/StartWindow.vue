<script setup lang="ts">
// The start window (step 6b part 3, owner 7 Dec 2026): after the first tour, once per account, over the person's own
// month: currency and "How much money do you have today?" (this month's start balance). Skip, × and Esc = don't ask
// again. "Explore demo" at the end of the tour: it waits until the person goes back to her own data. A click outside
// does nothing (an accidental click shouldn't lose the window for good).
import { computed, ref, useId, watch } from 'vue'
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import AmountInput from '@/components/AmountInput.vue'
import { t } from '@/i18n'
import { demoMode, prefs, setOpening } from '@/budget/store'
import type { Currency } from '@/budget/money'
import { monthName, thisMonth } from '@/budget/dates'
import { account, updateAccount } from '@/budget/account'
import { tourOpen } from './tour'

const props = defineProps<{ onMonth: boolean }>()
const CURRENCIES: Currency[] = ['PLN', 'EUR', 'USD']

const open = computed(
  () => props.onMonth && !!account.value?.tourSeen && !account.value.startDone && !demoMode.value && !tourOpen.value,
)
const currency = ref<Currency>(prefs.currency)
const amount = ref<number | null>(null)
const formula = ref<string>()
const bad = ref(false)
const field = ref<InstanceType<typeof AmountInput>>()
const amountId = useId()
const hintId = useId()
watch(open, (v) => { if (v) { currency.value = prefs.currency; amount.value = null; formula.value = undefined; bad.value = false } }, { immediate: true })

const month = computed(() => {
  const name = monthName(Number(thisMonth().slice(5, 7)))
  return name.charAt(0).toUpperCase() + name.slice(1)
})

function onAmount(v: { amount: number | null; formula?: string; valid: boolean }) {
  amount.value = v.amount
  formula.value = v.formula
  bad.value = !v.valid
}
function skip() {
  updateAccount({ startDone: true })
}
function save() {
  if (field.value && !field.value.commit()) return // a wrong formula stays marked; nothing is saved
  prefs.currency = currency.value
  if (amount.value !== null) setOpening(thisMonth(), amount.value)
  updateAccount({ startDone: true })
}
</script>

<template>
  <Dialog :open="open" @update:open="(v) => !v && skip()">
    <DialogContent class="gap-5" data-start-window :aria-describedby="undefined" @interact-outside.prevent>
      <DialogHeader>
        <DialogTitle class="text-lg">{{ t('start.title') }}</DialogTitle>
      </DialogHeader>
      <form class="grid gap-5" @submit.prevent="save">
        <fieldset>
          <legend class="text-sm font-medium">{{ t('start.currency') }}</legend>
          <RadioGroup v-model="currency" class="mt-2.5 grid gap-2.5">
            <div v-for="c in CURRENCIES" :key="c" class="flex items-center gap-2">
              <RadioGroupItem :id="`start-cur-${c}`" :value="c" />
              <Label :for="`start-cur-${c}`" class="font-normal">{{ t(`settings.preferences.currencies.${c}`) }}</Label>
            </div>
          </RadioGroup>
        </fieldset>
        <div class="grid gap-1.5">
          <label :for="amountId" class="text-sm font-medium">{{ t('start.money') }}</label>
          <AmountInput
            :id="amountId"
            ref="field"
            :currency="currency"
            :amount="amount"
            :formula="formula"
            :invalid="bad"
            :describedby="hintId"
            class="h-11 text-left"
            @change="onAmount"
          />
          <p :id="hintId" class="text-muted-foreground text-xs" :class="bad && 'text-destructive'">
            {{ bad ? t('form.invalidAmount') : t('start.hint', { month }) }}
          </p>
        </div>
        <DialogFooter class="gap-2">
          <Button type="button" variant="ghost" @click="skip">{{ t('start.skip') }}</Button>
          <Button type="submit">{{ t('start.save') }}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
