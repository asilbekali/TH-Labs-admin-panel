import { describe, expect, it } from 'vitest'
import { diff, featureOf, pageFor, shortName, startOfOfficeDay, toSnapshot } from './snapshot'
import type { CityPlus } from './types'

const NOW = '2026-11-28T10:00:00.000Z'

function city(over: Partial<CityPlus> = {}): CityPlus {
  return {
    now: NOW,
    from: '2026-11-27T19:00:00.000Z',
    people: [],
    today: {
      visitors: 10, appVisitors: 2, pageviews: 40, signups: 1, purchases: 0,
      subscriptions: 0, tokenPacks: 0, tokensSold: 0, revenue: { usd: 0 },
    },
    recentSignups: [],
    recentPurchases: [],
    ...over,
  }
}

const person = (id: number, path: string, doing: string | null = null) => ({
  visitorId: `v${id}`, site: 'app', path, doing, since: NOW, lastSeen: NOW,
  user: { id, name: 'Dilnoza Karimova', email: 'd@example.com', role: 'USER' as const },
})

const snap = (c: CityPlus) => toSnapshot(c, { totalUsers: null, hourly: null, logs: [], now: Date.parse(NOW) })

describe('mission control snapshot', () => {
  it('starts the day at midnight in Tashkent, not UTC', () => {
    // 01:00 in Tashkent on the 28th is still 20:00 UTC on the 27th.
    expect(startOfOfficeDay(Date.parse('2026-11-27T20:00:00Z'))).toBe('2026-11-27T19:00:00.000Z')
  })

  it('puts people in the right building and never shows a surname or email', () => {
    expect(pageFor('landing', '/pricing')).toBe('gate')
    expect(pageFor('app', '/realtime/session')).toBe('realtime')
    expect(pageFor('app', '/plans')).toBe('billing')
    expect(shortName('Dilnoza Karimova')).toBe('Dilnoza K.')
    const s = snap(city({ people: [person(1, '/tts', 'Generating speech')] }))
    expect(s.onlineUsers[0]).toMatchObject({ name: 'Dilnoza K.', page: 'tts', icon: 'speech' })
    expect(JSON.stringify(s)).not.toContain('d@example.com')
  })

  it('classifies feature use from what was logged', () => {
    expect(featureOf('realtime.session /realtime')).toBe('live')
    expect(featureOf('tts.generate')).toBe('tts')
    expect(featureOf('dubbing.create /dubbing')).toBe('video')
    expect(featureOf('billing.update')).toBeNull()
  })

  it('reports nothing on the first snapshot, then arrivals, moves, leaves and purchases', () => {
    const a = snap(city({ people: [person(1, '/studio'), person(2, '/docs')] }))
    expect(diff(null, a)).toEqual([])

    const b = snap(
      city({
        people: [person(1, '/realtime'), person(3, '/tts')],
        recentPurchases: [
          {
            id: 'pay1', amountCents: 1900, currency: 'usd', description: 'Creator pack',
            kind: 'tokens', createdAt: NOW, user: { id: 1, name: 'Dilnoza Karimova', email: '' },
          },
        ],
      }),
    )
    const events = diff(a, b)
    expect(events.find((e) => e.user.id === '1' && e.type === 'presence')).toMatchObject({
      from: 'studio',
      to: 'realtime',
    })
    expect(events.find((e) => e.user.id === '3')).toMatchObject({ type: 'presence', from: 'gate', to: 'tts' })
    expect(events.find((e) => e.user.id === '2')).toMatchObject({ type: 'leave', to: 'gate' })
    expect(events.find((e) => e.type === 'purchase')).toMatchObject({ amount: 1900, pack: 'Creator pack' })
  })
})
