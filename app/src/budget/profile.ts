// The person's profile (prototype until step 9: kept in this browser per account; from step 9 it comes from the account).
import { reactive, watch } from 'vue'

export interface Profile {
  name: string
  email: string
  photo?: string // a small JPEG as a data URL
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
  Object.assign(profile, { name: '', email: '' }, saved)
}
export const profileKey = (id: string) => `${KEY}:${id}`
export const LEGACY_PROFILE_KEY = KEY

export function saveProfile(p: Profile) {
  profile.name = p.name.trim()
  profile.email = p.email.trim()
  if (p.photo) profile.photo = p.photo
  else delete profile.photo
}

/** Password rules (decided in step 2): at least 8 characters, a letter, a number and a special character. */
/** The symbols Supabase counts for its password rule "lowercase, uppercase letters, digits and symbols". */
export const SYMBOL = /[!@#$%^&*()_+\-=[\]{};':"|<>?,./`~\\]/
export const passwordOk = (p: string) => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && SYMBOL.test(p)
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
