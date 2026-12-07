// Short messages at the bottom of the screen, with an optional action ("Undo", "Change date").
// Used instead of windows for things that can be undone.
import { ref } from 'vue'

export interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}
export const toasts = ref<Toast[]>([])
let next = 1

export function showToast(text: string, action?: Toast['action'], ms = 7000) {
  const id = next++
  toasts.value = [...toasts.value.slice(-2), { id, text, action }]
  setTimeout(() => closeToast(id), ms)
}
export const closeToast = (id: number) => (toasts.value = toasts.value.filter((t) => t.id !== id))
