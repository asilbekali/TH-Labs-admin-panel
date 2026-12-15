/**
 * Light / dark theme, the same way the Business panel does it: index.html
 * sets data-theme before React mounts (no flash), a saved choice wins over the
 * system setting, and switching spreads the new theme from the toggle as a
 * growing circle (View Transitions API).
 */
import { useCallback, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'
const KEY = 'th-admin-theme'

const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const notify = () => listeners.forEach((l) => l())

const read = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* private mode: the choice still applies for this visit */
  }
  notify()
}

export interface Point {
  x: number
  y: number
}

export function switchTheme(theme: Theme, origin?: Point) {
  const root = document.documentElement
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> }
  }
  if (theme === read() || reduce || typeof doc.startViewTransition !== 'function') {
    setTheme(theme)
    return
  }
  const x = origin?.x ?? window.innerWidth - 48
  const y = origin?.y ?? 48
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  // Colour transitions would fade inside the snapshot and blur the edge.
  root.classList.add('theme-switching')
  const transition = doc.startViewTransition(() => flushSync(() => setTheme(theme)))
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      )
    })
    .catch(() => {
      /* transition skipped: the theme is already applied */
    })
  transition.finished.finally(() => root.classList.remove('theme-switching'))
}

export function useTheme(): [Theme, (origin?: Point) => void] {
  const theme = useSyncExternalStore(subscribe, read, () => 'light' as Theme)
  const toggle = useCallback((origin?: Point) => switchTheme(read() === 'dark' ? 'light' : 'dark', origin), [])
  return [theme, toggle]
}
