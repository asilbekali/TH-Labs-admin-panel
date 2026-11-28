/**
 * Everything the team may want to change on the office TV without touching
 * the components: goals, the deadline, the ticker, which page is which
 * building, and how often money is celebrated.
 */
import type { PageId } from './types'

/** "Today" starts at 00:00 here, and the clock shows this zone. */
export const TIMEZONE = 'Asia/Tashkent'
/** Fixed offset of TIMEZONE in minutes. Tashkent has no daylight saving. */
export const TZ_OFFSET_MIN = 5 * 60

/**
 * An optional countdown in the top bar. It hides itself once `at` has passed;
 * set it to the next date that matters, or to null to leave the corner empty.
 */
export const DEADLINE: { at: string; label: string; note: string } | null = {
  at: '2026-12-11T23:59:59+05:00',
  label: 'Dec 11 · Revenue deadline',
  note: 'Every hour counts. Sell, ship, repeat.',
}

export const GOALS = {
  /** Revenue bar target, in cents. */
  revenueCents: 500_000,
  /** Typed in by hand — deals are not in the database. */
  b2bDeals: { signed: 2, target: 10 },
  activeUsersTarget: 10_000,
}

/**
 * Every time today's takings pass another step, the TV speaks and celebrates.
 * In cents: 100_000 = $1,000.
 */
export const CHEER_STEP_CENTS = 100_000

export const TICKER = [
  'Your voice, in every language',
  '42+ languages for dubbing',
  'Real-time dubbing extension is live on the Chrome Web Store',
  "2 B2B deals signed: TechJobs and Najot Ta'lim",
  'Next goal: 10 B2B deals',
  'Target: $5,000 MRR',
  'th-labs.uz',
]

/** The buildings, on the iso grid: x = cx + (i − j)·100, y = cy + (i + j)·50. */
export const BUILDINGS: Array<{ id: PageId; name: string; i: number; j: number }> = [
  { id: 'studio', name: 'Studio', i: -1, j: -1 },
  { id: 'realtime', name: 'Real-time dubbing', i: 0, j: -1 },
  { id: 'tts', name: 'Text to speech', i: -1, j: 0 },
  { id: 'developers', name: 'Developers', i: 1, j: -1 },
  { id: 'works', name: 'My works', i: -1, j: 1 },
  { id: 'billing', name: 'Plans and billing', i: 1, j: 0 },
  { id: 'docs', name: 'Docs', i: 0, j: 1 },
  { id: 'settings', name: 'Settings', i: 0, j: 0 },
]
export const GATE = { i: 1, j: 1 }

/**
 * Studio path prefix → building, first match wins. Anything unmatched in the
 * signed-in app (home, tools) stands in the Studio; th-labs.uz is the gate.
 */
export const PATH_TO_PAGE: Array<[prefix: string, page: PageId]> = [
  ['/studio', 'studio'],
  ['/realtime', 'realtime'],
  ['/tts', 'tts'],
  ['/developers', 'developers'],
  ['/works', 'works'],
  ['/plans', 'billing'],
  ['/docs', 'docs'],
  ['/account', 'settings'],
  ['/settings', 'settings'],
  ['/editor', 'studio'],
  ['/video-editor', 'studio'],
]
export const DEFAULT_APP_PAGE: PageId = 'studio'

/** Drop this file in public/sounds/ to replace the built-in purchase sound. */
export const PURCHASE_SOUND_URL = '/sounds/purchase.mp3'
