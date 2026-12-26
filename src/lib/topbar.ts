// A page's own buttons can sit in the top bar: Layout offers a place for them
// and the page renders into it with a portal.
import { useSyncExternalStore } from 'react'

let slot: HTMLElement | null = null
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const setActionsSlot = (el: HTMLElement | null) => {
  if (slot === el) return
  slot = el
  listeners.forEach((l) => l())
}
export const useActionsSlot = () => useSyncExternalStore(subscribe, () => slot, () => null)

export const greeting = (h = new Date().getHours()) => (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')
