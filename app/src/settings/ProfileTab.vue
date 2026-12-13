<script setup lang="ts">
// Settings › Profile (step 9 part C): card Profile = photo (this browser until step 12) and name (server), "Save changes";
// A click on the avatar picks a photo; "Save changes" and Cancel show only after a new photo or a click into Name
// (owner, 11 Dec 2026). All action buttons sit on the right.
// card Login = email and password shown as text, each with "Change…" that opens its form in place (owner, 11 Dec 2026):
// email (confirmed by links to the current and the new address; a note shows the waiting address), password (the current
// one is checked; other devices are logged out). Esc or Cancel closes a form. Delete account at the bottom (30-day trash).
// Step 10 (owner, 11 Dec 2026): an account made by Google shows "You log in with Google" under the email (no Change email)
// and "No password yet" with "Set a password" (new password only); once set, the card works as for an email account.
import { computed, nextTick, reactive, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Trash2Icon, UserIcon } from '@/components/icons'
import PasswordRules from '@/components/PasswordRules.vue'
import { showToast } from '@/components/toast'
import { t } from '@/i18n'
import { account, changeEmail, changePassword, deleteAccount, pendingEmail, saveName, setPassword } from '@/budget/account'
import { auth } from '@/auth/authState'
import { nameProblem, newPasswordProblem } from '@/auth/checks'
import { emailOk, profile, savePhoto, shownPhoto, smallPhoto } from '@/budget/profile'

// ---- photo, name ----
const draft = reactive({ name: profile.name, photo: shownPhoto() })
const err = reactive({ name: '', form: '' })
const saving = ref(false)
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
const dirty = computed(() => draft.name !== profile.name || draft.photo !== shownPhoto())
/** The cursor went into Name: Save and Cancel show (and stay until one of them is used). */
const editing = ref(false)
function undo() {
  editing.value = false
  Object.assign(draft, { name: profile.name, photo: shownPhoto() })
  Object.assign(err, { name: '', form: '' })
  photoError.value = ''
}
async function save() {
  err.name = nameProblem(draft.name)
  err.form = ''
  if (err.name || saving.value) return
  saving.value = true
  const photoSaved = await savePhoto(draft.photo)
  const p = draft.name.trim() !== profile.name ? await saveName(draft.name) : undefined
  saving.value = false
  if (p) return void (err.form = p.message)
  if (!photoSaved) return void (err.form = t('auth.serverProblem'))
  draft.name = profile.name // trimmed: the buttons hide again
  editing.value = false
  showToast(t('settings.saved'), undefined, 2500)
}

// ---- forms opened by "Change email" / "Change password" (one at a time) ----
const openForm = ref<'' | 'email' | 'password'>('')
const emailButton = ref<InstanceType<typeof Button>>()
const passwordButton = ref<InstanceType<typeof Button>>()
const el = (b?: InstanceType<typeof Button>) => b?.$el as HTMLElement | undefined
async function openChange(which: 'email' | 'password') {
  closeChange(false)
  openForm.value = which
  await nextTick()
  document.getElementById(which === 'email' ? 'new-email' : noPassword.value ? 'pw-new' : 'pw-current')?.focus()
}
function closeChange(focusBack = true) {
  const was = openForm.value
  openForm.value = ''
  Object.assign(em, { value: '', error: '', form: '' })
  Object.assign(pw, { current: '', next: '', repeat: '', show: false })
  Object.assign(pwErr, { current: '', next: '', repeat: '', form: '' })
  if (focusBack && was) void nextTick(() => el(was === 'email' ? emailButton.value : passwordButton.value)?.focus())
}

// ---- email ----
const em = reactive({ value: '', error: '', form: '' })
const sendingEmail = ref(false)
async function onChangeEmail() {
  em.error = !emailOk(em.value)
    ? t('settings.profile.invalidEmail')
    : em.value.trim().toLowerCase() === profile.email.toLowerCase()
      ? t('settings.profile.sameEmail')
      : ''
  em.form = ''
  if (em.error || sendingEmail.value) return
  sendingEmail.value = true
  const p = await changeEmail(em.value)
  sendingEmail.value = false
  if (p) {
    if (p.message === t('settings.profile.emailTaken')) em.error = p.message
    else em.form = p.message
    return
  }
  closeChange()
  showToast(t('settings.profile.emailSent'), undefined, 4000)
}

// ---- password ----
/** An account made by Google with no password yet: "Set a password" asks only for the new one. */
const noPassword = computed(() => !!account.value && !account.value.password)
const pw = reactive({ current: '', next: '', repeat: '', show: false })
const pwErr = reactive({ current: '', next: '', repeat: '', form: '' })
const changing = ref(false)
async function onChangePassword() {
  pwErr.current = noPassword.value || pw.current ? '' : t('settings.profile.needCurrent')
  pwErr.next = newPasswordProblem(pw.next)
  pwErr.repeat = !pwErr.next && pw.next !== pw.repeat ? t('settings.profile.noMatch') : ''
  pwErr.form = ''
  if (pwErr.current || pwErr.next || pwErr.repeat || changing.value) return
  changing.value = true
  const first = noPassword.value
  const p = first ? await setPassword(pw.next) : await changePassword(pw.current, pw.next)
  changing.value = false
  if (p) {
    pwErr[p.field ?? 'form'] = p.message
    return
  }
  closeChange()
  showToast(t(first ? 'settings.profile.passwordSet' : 'settings.profile.passwordChanged'), undefined, 4000)
}

// ---- delete account ----
const asking = ref(false)
async function removeAccount() {
  auth.notice = t('auth.deleted') // read by Log in when it opens
  const p = await deleteAccount()
  if (!p) return
  auth.notice = ''
  showToast(p.message, undefined, 5000)
}
const card = 'bg-card text-card-foreground rounded-lg border p-4'
const field = 'grid gap-1.5'
const errorText = 'text-destructive text-xs'
/** Every action row of this tab: on the right, Cancel first, the main button last (owner, 11 Dec 2026). */
const actions = 'flex flex-wrap justify-end gap-2'
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-4">
    <form :class="card" class="grid gap-4" novalidate @submit.prevent="save">
      <div class="flex flex-wrap items-center gap-4">
        <!-- a click on the avatar picks a photo (owner, 11 Dec 2026: no separate button) -->
        <input ref="file" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" @change="onPhoto" />
        <button
          type="button"
          class="bg-muted text-muted-foreground hover:ring-ring/50 focus-visible:ring-ring/50 group relative flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border outline-none hover:ring-3 focus-visible:ring-3"
          :title="t('settings.profile.photoChange')"
          @click="file?.click()"
        >
          <img v-if="draft.photo" :src="draft.photo" alt="" referrerpolicy="no-referrer" class="size-full object-cover" />
          <UserIcon v-else class="size-7" aria-hidden="true" />
          <span class="sr-only">{{ t('settings.profile.photoChange') }}</span>
        </button>
        <div class="grid min-w-0 flex-1 basis-40 gap-1">
          <span class="text-sm font-medium">{{ t('settings.profile.photo') }}</span>
          <p class="text-muted-foreground text-xs">{{ t('settings.profile.photoHint') }}</p>
          <p v-if="photoError" :class="errorText" role="alert">{{ photoError }}</p>
          <button
            v-if="draft.photo"
            type="button"
            class="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 justify-self-start rounded-sm text-xs underline outline-none focus-visible:ring-3"
            @click="draft.photo = undefined"
          >
            {{ t('settings.profile.photoRemove') }}
          </button>
        </div>
      </div>
      <div :class="field">
        <Label for="profile-name">{{ t('settings.profile.name') }}</Label>
        <Input
          id="profile-name"
          v-model="draft.name"
          autocomplete="name"
          :placeholder="t('settings.profile.namePlaceholder')"
          :aria-invalid="!!err.name || undefined"
          :aria-describedby="err.name ? 'profile-name-error' : undefined"
          @focus="editing = true"
        />
        <p v-if="err.name" id="profile-name-error" :class="errorText">{{ err.name }}</p>
      </div>
      <p v-if="err.form" :class="errorText" role="alert">{{ err.form }}</p>
      <!-- Save and Cancel only after a change (owner, 11 Dec 2026) -->
      <div v-if="editing || dirty || saving" :class="actions">
        <Button type="button" variant="ghost" :disabled="saving" @click="undo">{{ t('settings.cancel') }}</Button>
        <Button type="submit" :disabled="saving">{{ saving ? t('settings.profile.saving') : t('settings.profile.save') }}</Button>
      </div>
    </form>

    <section :class="card" aria-labelledby="login-title">
      <h2 id="login-title" class="text-sm font-semibold">{{ t('settings.profile.loginTitle') }}</h2>

      <!-- email -->
      <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div class="min-w-0">
          <p class="text-muted-foreground text-xs">{{ t('settings.profile.email') }}</p>
          <p class="text-sm break-all">{{ profile.email }}</p>
          <p v-if="account?.google" class="text-muted-foreground text-xs">
            {{ noPassword ? t('settings.profile.viaGoogle') : t('settings.profile.alsoGoogle') }}
          </p>
        </div>
        <Button v-if="openForm !== 'email' && !noPassword" ref="emailButton" variant="outline" size="sm" class="ml-auto" @click="openChange('email')">
          {{ t('settings.profile.changeEmail') }}
        </Button>
      </div>
      <p v-if="pendingEmail" class="bg-muted mt-2 rounded-md px-3 py-2 text-xs" role="status">
        {{ t('settings.profile.emailPending', { email: pendingEmail }) }}
      </p>
      <form v-if="openForm === 'email'" class="mt-3 grid gap-4" novalidate @submit.prevent="onChangeEmail" @keydown.esc.prevent="closeChange()">
        <div :class="field">
          <Label for="new-email">{{ t('settings.profile.newEmail') }}</Label>
          <Input
            id="new-email"
            v-model="em.value"
            type="email"
            autocomplete="email"
            :placeholder="t('settings.profile.emailPlaceholder')"
            :aria-invalid="!!em.error || undefined"
            :aria-describedby="em.error ? 'new-email-hint new-email-error' : 'new-email-hint'"
          />
          <p v-if="em.error" id="new-email-error" :class="errorText">{{ em.error }}</p>
          <p id="new-email-hint" class="text-muted-foreground text-xs">{{ t('settings.profile.emailHint') }}</p>
        </div>
        <p v-if="em.form" :class="errorText" role="alert">{{ em.form }}</p>
        <div :class="actions">
          <Button type="button" variant="ghost" @click="closeChange()">{{ t('settings.cancel') }}</Button>
          <Button type="submit" :disabled="sendingEmail">{{ sendingEmail ? t('settings.profile.sending') : t('settings.profile.changeEmail') }}</Button>
        </div>
      </form>

      <div class="border-border my-4 border-t" />

      <!-- password -->
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <p class="text-muted-foreground text-xs">{{ t('settings.profile.password') }}</p>
          <p v-if="noPassword" class="text-muted-foreground text-sm">{{ t('settings.profile.noPassword') }}</p>
          <p v-else class="text-sm" aria-hidden="true">••••••••</p>
        </div>
        <Button v-if="openForm !== 'password'" ref="passwordButton" variant="outline" size="sm" class="ml-auto" @click="openChange('password')">
          {{ noPassword ? t('settings.profile.setPassword') : t('settings.profile.changePassword') }}
        </Button>
      </div>
      <form v-if="openForm === 'password'" class="mt-3 grid gap-4" novalidate @submit.prevent="onChangePassword" @keydown.esc.prevent="closeChange()">
        <!-- for password managers: the account this password belongs to -->
        <input type="email" :value="profile.email" autocomplete="username" class="sr-only" tabindex="-1" aria-hidden="true" readonly />
        <p v-if="noPassword" id="pw-set-hint" class="text-muted-foreground text-xs">{{ t('settings.profile.setPasswordHint') }}</p>
        <div v-else :class="field">
          <Label for="pw-current">{{ t('settings.profile.current') }}</Label>
          <Input
            id="pw-current"
            v-model="pw.current"
            :type="pw.show ? 'text' : 'password'"
            autocomplete="current-password"
            :aria-invalid="!!pwErr.current || undefined"
            :aria-describedby="pwErr.current ? 'pw-current-error' : undefined"
          />
          <p v-if="pwErr.current" id="pw-current-error" :class="errorText">{{ pwErr.current }}</p>
        </div>
        <div :class="field">
          <Label for="pw-new">{{ t('settings.profile.newPassword') }}</Label>
          <Input
            id="pw-new"
            v-model="pw.next"
            :type="pw.show ? 'text' : 'password'"
            autocomplete="new-password"
            :aria-invalid="!!pwErr.next || undefined"
            :aria-describedby="pwErr.next ? 'pw-rules pw-new-error' : 'pw-rules'"
          />
          <PasswordRules id="pw-rules" :value="pw.next" />
          <p v-if="pwErr.next" id="pw-new-error" :class="errorText">{{ pwErr.next }}</p>
        </div>
        <div :class="field">
          <Label for="pw-repeat">{{ t('settings.profile.repeat') }}</Label>
          <Input
            id="pw-repeat"
            v-model="pw.repeat"
            :type="pw.show ? 'text' : 'password'"
            autocomplete="new-password"
            :aria-invalid="!!pwErr.repeat || undefined"
            :aria-describedby="pwErr.repeat ? 'pw-repeat-error' : undefined"
          />
          <p v-if="pwErr.repeat" id="pw-repeat-error" :class="errorText">{{ pwErr.repeat }}</p>
        </div>
        <label class="flex items-center gap-2 text-sm">
          <Checkbox :model-value="pw.show" @update:model-value="(v) => (pw.show = v === true)" />
          {{ t('settings.profile.show') }}
        </label>
        <p v-if="pwErr.form" :class="errorText" role="alert">{{ pwErr.form }}</p>
        <div :class="actions">
          <Button type="button" variant="ghost" @click="closeChange()">{{ t('settings.cancel') }}</Button>
          <Button type="submit" :disabled="changing">
            {{ changing ? t('settings.profile.changing') : noPassword ? t('settings.profile.setPassword') : t('settings.profile.changePassword') }}
          </Button>
        </div>
      </form>
    </section>

    <section :class="card" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div class="min-w-0 flex-1 basis-56">
        <h2 class="text-sm font-semibold">{{ t('settings.profile.dangerTitle') }}</h2>
        <p class="text-muted-foreground mt-0.5 text-xs">{{ t('settings.profile.dangerText') }}</p>
      </div>
      <Button variant="destructive" class="ml-auto" @click="asking = true"><Trash2Icon />{{ t('settings.profile.deleteAccount') }}</Button>
    </section>

    <AlertDialog v-model:open="asking">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('settings.profile.deleteTitle') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ t('settings.profile.deleteText') }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{{ t('settings.cancel') }}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="removeAccount">{{ t('settings.profile.deleteConfirm') }}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
