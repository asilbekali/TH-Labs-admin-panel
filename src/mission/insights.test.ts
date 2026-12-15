import { describe, expect, it } from 'vitest'
import { insightsFor } from './insights'
import type { Snapshot } from './types'

const base: Snapshot = {
  currency: 'usd',
  revenueAllTime: 100_000,
  earnedToday: 25_000,
  purchasesToday: 5,
  creditsSoldToday: 1000,
  visitorsToday: 100,
  newAccountsToday: 1,
  totalUsers: 50,
  peopleNow: 3,
  websiteNow: 1,
  pageVisitsToday: { studio: 9, realtime: 1, tts: 0, developers: 0, works: 0, billing: 0, docs: 0, settings: 0 },
  pageVisitsAreLive: false,
  featureUsesToday: { video: 2, live: 7, tts: 1 },
  activity24h: null,
  onlineUsers: [],
  feed: [],
  terminal: [],
}

describe('insightsFor', () => {
  it('says nothing before the first snapshot', () => {
    expect(insightsFor(null)).toEqual([])
  })

  it('reads the numbers in plain English', () => {
    const lines = insightsFor(base)
    expect(lines).toContain('3 people are on TH-Labs right now.')
    expect(lines).toContain("Real-time dubbing is today's top feature: 7 uses.")
    expect(lines).toContain('1 new person signed up today.')
    expect(lines).toContain('1 in 20 visitors bought something today.')
    expect(lines).toContain('$750 more today and we celebrate!')
  })

  it('skips sentences that would be about zero', () => {
    const lines = insightsFor({ ...base, peopleNow: 0, newAccountsToday: 0, purchasesToday: 0, earnedToday: 0 })
    expect(lines.join(' ')).not.toMatch(/right now\.|signed up|bought|celebrate/)
  })
})
