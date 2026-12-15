import type { ReactElement } from 'react'

export interface Command {
  id: string
  label: string
  /** Extra words the filter should match, e.g. "money" for Billing. */
  keywords?: string
  group: string
  icon: (p: { className?: string }) => ReactElement
  /** A route to open, or an action to run. */
  to?: string
  run?: () => void
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const PALETTE_KEY = isMac ? '⌘K' : 'Ctrl K'
