<script setup lang="ts">
// Settings › Profile: photo, name, email ("Save changes"), password ("Change password"), Delete account at the bottom
// (asks in a window). Prototype: kept in this browser; nothing is sent; real login comes in step 9.
import { reactive, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { ImageIcon, Trash2Icon, UserIcon } from '@/components/icons'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import { deleteEverything } from '@/budget/store'
import { clearProfile, emailOk, passwordOk, profile, saveProfile, smallPhoto } from '@/budget/profile'

const draft = reactive({ name: profile.name, email: profile.email, photo: profile.photo })
const tried = ref(false)
const photoError = ref('')
const file = ref<HTMLInputElement>()
async function onPhoto(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  const small = await smallPhoto(f)
  photoError.value = small ? '' : t('settings.profile.photoBad')
  if (small) draft.photo = small
}
const emailBad = () => !!draft.email.trim() && !emailOk(draft.email)
function save() {
  tried.value = true
  if (emailBad()) return
  saveProfile({ ...draft })
  showToast(t('settings.saved'), undefined, 2500)
}

const pw = reactive({ current: '', next: '', repeat: '', show: false })
const pwError = ref('')
function changePassword() {
  pwError.value = !pw.current
    ? t('settings.profile.needCurrent')
    : !passwordOk(pw.next)
      ? t('settings.profile.wrongRules')
      : pw.next !== pw.repeat
        ? t('settings.profile.noMatch')
        : ''
  if (pwError.value) return
  Object.assign(pw, { current: '', next: '', repeat: '' })
  showToast(t('settings.profile.passwordChanged'), undefined, 3000)
}

const asking = ref(false)
function deleteAccount() {
  deleteEverything()
  clearProfile()
  Object.assign(draft, { name: '', email: '', photo: undefined })
  showToast(t('settings.profile.deleted'), undefined, 5000)
  history.pushState(null, '', '/')
  dispatchEvent(new PopStateEvent('popstate'))
}
const card = 'bg-card text-card-foreground rounded-lg border p-4'
const field = 'grid gap-1.5'
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <p class="text-muted-foreground text-sm">{{ t('settings.profile.prototypeNote') }}</p>
    <form :class="card" class="grid gap-4" novalidate @submit.prevent="save">
      <div class="flex flex-wrap items-center gap-4">
        <span class="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border">
          <img v-if="draft.photo" :src="draft.photo" alt="" class="size-full object-cover" />
          <UserIcon v-else class="size-7" aria-hidden="true" />
        </span>
        <div class="grid gap-1">
          <span class="text-sm font-medium">{{ t('settings.profile.photo') }}</span>
          <div class="flex flex-wrap gap-2">
            <input ref="file" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" @change="onPhoto" />
            <Button type="button" variant="outline" size="sm" @click="file?.click()"><ImageIcon />{{ t('settings.profile.photoChange') }}</Button>
            <Button v-if="draft.photo" type="button" variant="ghost" size="sm" @click="draft.photo = undefined">{{ t('settings.profile.photoRemove') }}</Button>
          </div>
          <p class="text-muted-foreground text-xs">{{ t('settings.profile.photoHint') }}</p>
          <p v-if="photoError" class="text-destructive text-xs" role="alert">{{ photoError }}</p>
        </div>
      </div>
      <div :class="field">
        <Label for="profile-name">{{ t('settings.profile.name') }}</Label>
        <Input id="profile-name" v-model="draft.name" autocomplete="name" :placeholder="t('settings.profile.namePlaceholder')" />
      </div>
      <div :class="field">
        <Label for="profile-email">{{ t('settings.profile.email') }}</Label>
        <Input
          id="profile-email"
          v-model="draft.email"
          type="email"
          autocomplete="email"
          :placeholder="t('settings.profile.emailPlaceholder')"
          :aria-invalid="(tried && emailBad()) || undefined"
          aria-describedby="profile-email-hint profile-email-error"
        />
        <p id="profile-email-hint" class="text-muted-foreground text-xs">{{ t('settings.profile.emailHint') }}</p>
        <p id="profile-email-error" class="text-destructive text-xs" :class="!(tried && emailBad()) && 'sr-only'">{{ tried && emailBad() ? t('settings.profile.invalidEmail') : '' }}</p>
      </div>
      <div><Button type="submit">{{ t('settings.profile.save') }}</Button></div>
    </form>

    <form :class="card" class="grid gap-4" novalidate @submit.prevent="changePassword">
      <h2 class="text-sm font-semibold">{{ t('settings.profile.password') }}</h2>
      <div :class="field">
        <Label for="pw-current">{{ t('settings.profile.current') }}</Label>
        <Input id="pw-current" v-model="pw.current" :type="pw.show ? 'text' : 'password'" autocomplete="current-password" />
      </div>
      <div :class="field">
        <Label for="pw-new">{{ t('settings.profile.newPassword') }}</Label>
        <Input id="pw-new" v-model="pw.next" :type="pw.show ? 'text' : 'password'" autocomplete="new-password" aria-describedby="pw-rules" />
        <p id="pw-rules" class="text-muted-foreground text-xs">{{ t('settings.profile.rules') }}</p>
      </div>
      <div :class="field">
        <Label for="pw-repeat">{{ t('settings.profile.repeat') }}</Label>
        <Input id="pw-repeat" v-model="pw.repeat" :type="pw.show ? 'text' : 'password'" autocomplete="new-password" />
      </div>
      <label class="flex items-center gap-2 text-sm">
        <Checkbox :model-value="pw.show" @update:model-value="(v) => (pw.show = v === true)" />
        {{ t('settings.profile.show') }}
      </label>
      <p v-if="pwError" class="text-destructive text-xs" role="alert">{{ pwError }}</p>
      <div><Button type="submit" variant="outline">{{ t('settings.profile.changePassword') }}</Button></div>
    </form>

    <section :class="card">
      <h2 class="text-sm font-semibold">{{ t('settings.profile.dangerTitle') }}</h2>
      <p class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.profile.dangerText') }}</p>
      <Button variant="destructive" class="mt-3" @click="asking = true"><Trash2Icon />{{ t('settings.profile.deleteAccount') }}</Button>
    </section>

    <AlertDialog v-model:open="asking">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('settings.profile.deleteTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ t('settings.profile.deleteText') }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ t('settings.cancel') }}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="deleteAccount">{{ t('settings.profile.deleteConfirm') }}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
