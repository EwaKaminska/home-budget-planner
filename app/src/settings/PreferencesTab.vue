<script setup lang="ts">
// Settings › Preferences: language (English until step 11), currency, default theme. Saved at once (no Save button).
// Choosing a theme here also drops the header button's choice in this browser, so the new default shows at once.
import { computed } from 'vue'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import { clearThemeNow, prefs } from '@/budget/store'
import type { ThemeChoice } from '@/budget/store'
import type { Currency } from '@/budget/money'

const CURRENCIES: Currency[] = ['PLN', 'EUR', 'USD']
const THEMES: ThemeChoice[] = ['light', 'dark', 'system']
const saved = () => showToast(t('settings.saved'), undefined, 2500)
const currency = computed({
  get: () => prefs.currency,
  set: (v: Currency) => { prefs.currency = v; saved() },
})
const theme = computed({
  get: () => prefs.theme,
  set: (v: ThemeChoice) => { prefs.theme = v; clearThemeNow(); saved() },
})
const card = 'bg-card text-card-foreground rounded-lg border p-4'
const title = 'text-sm font-semibold'
const hint = 'text-muted-foreground mt-0.5 text-xs'
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <p class="text-muted-foreground text-sm">{{ t('settings.preferences.savedAtOnce') }}</p>
    <section :class="card">
      <label for="pref-language" :class="title">{{ t('settings.preferences.language') }}</label>
      <p id="pref-language-hint" :class="hint">{{ t('settings.preferences.languageHint') }}</p>
      <NativeSelect id="pref-language" model-value="en" class="mt-2 w-56" disabled aria-describedby="pref-language-hint">
        <NativeSelectOption value="en">{{ t('settings.preferences.english') }}</NativeSelectOption>
      </NativeSelect>
    </section>
    <section :class="card">
      <fieldset>
        <legend :class="title">{{ t('settings.preferences.currency') }}</legend>
        <p :class="hint">{{ t('settings.preferences.currencyHint') }}</p>
        <RadioGroup v-model="currency" class="mt-3 grid gap-2.5">
          <div v-for="c in CURRENCIES" :key="c" class="flex items-center gap-2">
            <RadioGroupItem :id="`cur-${c}`" :value="c" />
            <Label :for="`cur-${c}`" class="font-normal">{{ t(`settings.preferences.currencies.${c}`) }}</Label>
          </div>
        </RadioGroup>
      </fieldset>
    </section>
    <section :class="card">
      <fieldset>
        <legend :class="title">{{ t('settings.preferences.theme') }}</legend>
        <p :class="hint">{{ t('settings.preferences.themeHint') }}</p>
        <RadioGroup v-model="theme" class="mt-3 grid gap-2.5">
          <div v-for="th in THEMES" :key="th" class="flex items-center gap-2">
            <RadioGroupItem :id="`theme-${th}`" :value="th" />
            <Label :for="`theme-${th}`" class="font-normal">{{ t(`settings.preferences.themes.${th}`) }}</Label>
          </div>
        </RadioGroup>
      </fieldset>
    </section>
  </div>
</template>
