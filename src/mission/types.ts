import type { CityResponse, CityToday } from '../lib/types'

export type PageId =
  | 'studio'
  | 'realtime'
  | 'tts'
  | 'developers'
  | 'works'
  | 'billing'
  | 'docs'
  | 'settings'

export type ActionIcon =
  | 'video'
  | 'mic'
  | 'speech'
  | 'code'
  | 'play'
  | 'card'
  | 'docs'
  | 'settings'
  | 'sparkles'

export type Feature = 'video' | 'live' | 'tts'

export interface LiveUser {
  id: string
  /** Already shortened for a public screen: "Dilnoza K." */
  name: string
  page: PageId | 'gate'
  action: string
  icon: ActionIcon
  updatedAt: string
}

export interface FeedItem {
  id: string
  /** Matches LiveUser.id, so the drone of whoever acted can light up. */
  userId?: string
  kind: 'joined' | 'purchase' | 'dubbed'
  name: string
  text: string
  /** Cents, purchases only. */
  amount?: number
  tag: string
  at: string
}

/** One line of the terminal along the bottom. */
export interface TermLine {
  id: string
  at: string
  /** Short verb column: POST, MOVE, BUY, JOIN, LEAVE… */
  tag: string
  /** Who, already shortened — never an email. */
  who: string
  text: string
  /** Request status / duration, for log rows. */
  meta?: string
  ok: boolean
}

/** All money is in cents of `currency`. null → the API does not report it yet. */
export interface Snapshot {
  currency: string
  revenueAllTime: number | null
  earnedToday: number
  purchasesToday: number
  creditsSoldToday: number
  visitorsToday: number
  newAccountsToday: number
  totalUsers: number | null
  peopleNow: number
  websiteNow: number
  /** Visits per building today; falls back to who is there now. */
  pageVisitsToday: Record<PageId, number>
  pageVisitsAreLive: boolean
  featureUsesToday: Record<Feature, number>
  activity24h: number[] | null
  onlineUsers: LiveUser[]
  feed: FeedItem[]
  /** Latest audit-log requests, newest first. */
  terminal: TermLine[]
}

export interface LiveEvent {
  type: 'presence' | 'signup' | 'purchase' | 'dub' | 'leave'
  user: LiveUser
  amount?: number
  pack?: string
  feature?: Feature
  from?: string
  to?: string
  at: string
}

/**
 * GET /v1/admin/city, plus the fields Mission Control asks the API for in
 * docs/backend-mission-control-prompt.md. All optional — until the API sends
 * them the TV shows "—" or falls back to a real but narrower number.
 */
export type CityPlus = Omit<CityResponse, 'people' | 'today'> & {
  allTime?: { revenue: Record<string, number>; users?: number }
  today: CityToday & {
    pageVisits?: Partial<Record<PageId, number>>
    featureUses?: Partial<Record<Feature, number>>
  }
  people: Array<CityResponse['people'][number] & { action?: string | null; icon?: ActionIcon | null }>
}
