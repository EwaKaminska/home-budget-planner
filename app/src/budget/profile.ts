// The person's profile as shown (header, Settings): name and login email come from the account on the server
// (budget/account.ts); the own photo and the "Remove photo" mark are in `profiles` too (step 12, owner 13 Dec 2026).
import { reactive } from 'vue'
import { saveProfile } from './server'

export interface Profile {
  name: string
  email: string
  photo?: string // a small JPEG as a data URL
  googlePhoto?: string // the Google account's photo (from the login, step 10)
  noGooglePhoto?: boolean // "Remove photo" was used: show the initials, not the Google photo (owner, 11 Dec 2026)
}
let account = ''
export const profile = reactive<Profile>({ name: '', email: '' })

/** Opens another account's profile ('' = logged out: empty), with the photo settings read from the server. */
export function switchProfileAccount(id: string, saved: { photo?: string; noGooglePhoto?: boolean } = {}) {
  account = id
  delete profile.photo
  delete profile.googlePhoto
  delete profile.noGooglePhoto
  Object.assign(profile, { name: '', email: '' })
  if (saved.photo) profile.photo = saved.photo
  if (saved.noGooglePhoto) profile.noGooglePhoto = true
}
/** The photo settings the server (or another tab) sent, e.g. when coming back to the app. */
export function setServerPhoto(saved: { photo?: string; noGooglePhoto?: boolean }) {
  if (!account) return
  if (saved.photo) profile.photo = saved.photo
  else delete profile.photo
  if (saved.noGooglePhoto) profile.noGooglePhoto = true
  else delete profile.noGooglePhoto
}
/** Keys of the photo in this browser before step 12: removed once. */
export const profileKey = (id: string) => `hbp-v2-profile:${id}`

/** The photo shown (header, Settings): the own one, else the Google one, unless it was removed (owner, 11 Dec 2026). */
export const shownPhoto = (): string | undefined => profile.photo ?? (profile.noGooglePhoto ? undefined : profile.googlePhoto)

/** Saves the photo shown in Settings on the server: an own one, the Google one (no own photo), or none (back to the
 * initials). Returns false when the server couldn't save it (nothing changes then). */
export async function savePhoto(photo: string | undefined): Promise<boolean> {
  if (photo === shownPhoto() || !account) return true
  const own = photo && photo !== profile.googlePhoto ? photo : undefined
  const noGoogle = own ? !!profile.noGooglePhoto : !photo
  try {
    await saveProfile(account, { photo: own ?? null, no_google_photo: noGoogle })
  } catch (e) {
    console.error('Saving the photo failed', e)
    return false
  }
  if (own) profile.photo = own
  else delete profile.photo
  if (noGoogle) profile.noGooglePhoto = true
  else delete profile.noGooglePhoto
  return true
}

/** The symbols Supabase counts for its password rule "lowercase, uppercase letters, digits and symbols". */
export const SYMBOL = /[!@#$%^&*()_+\-=[\]{};':"|<>?,./`~\\]/
export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())

/** Makes a picture small (a square, cut from the middle, about 10 KB) for the profile. */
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
