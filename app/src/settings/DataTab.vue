<script setup lang="ts">
// Settings › Data: download a backup (a JSON file) and restore one (asks in a window: it replaces everything).
// In the demo, download gives the demo data and restore is off (restore always writes your own data). Restore needs a
// connection (it replaces all budget rows on the server).
import { computed, ref } from 'vue'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { DownloadIcon, ExternalLinkIcon, UploadIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { currentLanguage, t } from '@/i18n'
import { budget, connection, demoMode, makeBackup, readBackup, restoreBackup } from '@/budget/store'
import type { Backup } from '@/budget/store'
import { today } from '@/budget/dates'
import { dateLocale } from '@/i18n'

function download() {
  const blob = new Blob([JSON.stringify(makeBackup(), null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `budget-backup-${today()}${demoMode.value ? '-demo' : ''}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  showToast(t('settings.data.downloaded'), undefined, 3000)
}

const file = ref<HTMLInputElement>()
const error = ref('')
const pending = ref<Backup | null>(null) // the chosen backup, kept until the window has finished closing
const asking = ref(false)
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = '' // the same file can be chosen again
  if (!f) return
  // a backup replaces everything on the server: only with a connection (step 12 part 2)
  if (!navigator.onLine || connection.value === 'offline') return void (error.value = t('sync.restoreOffline'))
  const backup = readBackup(await f.text())
  error.value = backup ? '' : t('settings.data.notBackup')
  pending.value = backup
  asking.value = !!backup
}
const confirmText = computed(() =>
  pending.value
    ? t('settings.data.confirmText', {
        date: new Date(pending.value.saved).toLocaleString(dateLocale(), { dateStyle: 'long', timeStyle: 'short' }),
        items: pending.value.budget.items.length,
        now: budget.value.items.length,
      })
    : '',
)
function restore() {
  if (!pending.value) return
  restoreBackup(pending.value)
  asking.value = false
  showToast(t('settings.data.restored'), undefined, 3000)
}
const card = 'bg-card text-card-foreground rounded-lg border p-4'
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <section :class="card">
      <h2 class="text-sm font-semibold">{{ t('settings.data.backupTitle') }}</h2>
      <p class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.data.backupText') }}</p>
      <p v-if="demoMode" class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.data.demoDownload') }}</p>
      <Button variant="outline" class="mt-3" @click="download"><DownloadIcon />{{ t('settings.data.download') }}</Button>
    </section>
    <section :class="card">
      <h2 class="text-sm font-semibold">{{ t('settings.data.restoreTitle') }}</h2>
      <p class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.data.restoreText') }}</p>
      <p v-if="demoMode" class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.data.demoOff') }}</p>
      <input ref="file" type="file" accept="application/json,.json" class="sr-only" tabindex="-1" aria-hidden="true" @change="onFile" />
      <Button variant="outline" class="mt-3" :disabled="demoMode" aria-describedby="restore-error" @click="file?.click()"><UploadIcon />{{ t('settings.data.choose') }}</Button>
      <p id="restore-error" class="text-destructive mt-2 text-xs" :class="!error && 'sr-only'" aria-live="polite">{{ error }}</p>
    </section>
    <section :class="card">
      <h2 class="text-sm font-semibold">{{ t('settings.data.privacyTitle') }}</h2>
      <p class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.data.privacyText') }}</p>
      <Button as="a" variant="outline" class="mt-3" :href="`/privacy.html?lang=${currentLanguage()}`" target="_blank" rel="noopener"><ExternalLinkIcon />{{ t('settings.data.privacyLink') }}</Button>
    </section>

    <AlertDialog v-model:open="asking">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('settings.data.confirmTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmText }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ t('settings.cancel') }}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="restore">{{ t('settings.data.confirm') }}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
