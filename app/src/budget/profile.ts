// The person's profile as shown (header, Settings): name and login email come from the account on the server
// (budget/account.ts); the photo is kept in this browser per account until step 12.
import { reactive, watch } from 'vue'

export interface Profile {
  name: string
  email: string
  photo?: string // a small JPEG as a data URL
  googlePhoto?: string // the Google account's photo (from the login, step 10)
  noGooglePhoto?: boolean // "Remove photo" was used: show the initials, not the Google photo (owner, 11 Dec 2026)
}
const KEY = 'hbp-v2-profile'
let account = ''
const keyOf = () => (account ? `${KEY}:${account}` : KEY)
export const profile = reactive<Profile>({ name: '', email: '' })
watch(profile, () => account && localStorage.setItem(keyOf(), JSON.stringify(profile)), { deep: true })

/** Opens another account's profile ('' = logged out: empty, never saved). */
export function switchProfileAccount(id: string) {
  account = id
  const saved = (id && JSON.parse(localStorage.getItem(keyOf()) || '{}')) || {}
  delete profile.photo
  delete profile.googlePhoto
  delete profile.noGooglePhoto
  Object.assign(profile, { name: '', email: '' }, saved)
}
export const profileKey = (id: string) => `${KEY}:${id}`
export const LEGACY_PROFILE_KEY = KEY

/** The photo stays in this browser until step 12 (storage); name and email come from the account (server). */
/** The photo shown (header, Settings): the own one, else the Google one, unless it was removed (owner, 11 Dec 2026). */
export const shownPhoto = (): string | undefined => profile.photo ?? (profile.noGooglePhoto ? undefined : profile.googlePhoto)

/** Saves the photo shown in Settings: an own one, the Google one (nothing to save), or none (back to the initials). */
export function savePhoto(photo: string | undefined) {
  if (photo === shownPhoto()) return
  if (photo && photo !== profile.googlePhoto) {
    profile.photo = photo
    return
  }
  delete profile.photo
  if (photo) delete profile.noGooglePhoto
  else profile.noGooglePhoto = true
}

/** The symbols Supabase counts for its password rule "lowercase, uppercase letters, digits and symbols". */
export const SYMBOL = /[!@#$%^&*()_+\-=[\]{};':"|<>?,./`~\\]/
export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())

/** Makes a picture small (a square, cut from the middle) so it fits in the browser's storage. */
export function smallPhoto(file: File, size = 160): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = c.height = size
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    img.src = url
  })
}
