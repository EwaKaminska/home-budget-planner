// The person's profile (prototype 6a: kept in this browser; from step 9 it comes from the account).
import { reactive, watch } from 'vue'

export interface Profile {
  name: string
  email: string
  photo?: string // a small JPEG as a data URL
}
const KEY = 'hbp-v2-profile'
export const profile = reactive<Profile>({ name: '', email: '', ...JSON.parse(localStorage.getItem(KEY) || '{}') })
watch(profile, () => localStorage.setItem(KEY, JSON.stringify(profile)), { deep: true })

export function saveProfile(p: Profile) {
  profile.name = p.name.trim()
  profile.email = p.email.trim()
  if (p.photo) profile.photo = p.photo
  else delete profile.photo
}
export function clearProfile() {
  saveProfile({ name: '', email: '' })
}

/** Password rules (decided in step 2): at least 8 characters, a letter, a number and a special character. */
export const passwordOk = (p: string) => p.length >= 8 && /\p{L}/u.test(p) && /\d/.test(p) && /[^\p{L}\d]/u.test(p)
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
