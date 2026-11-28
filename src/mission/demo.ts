/**
 * ?demo=1 — a fake city for testing and pitching. It produces the same
 * CityPlus + log rows the API would, so demo and production run through the
 * same toSnapshot/diff code. Production never imports anything from here
 * unless the URL asks for it.
 */
import type { LogRow } from '../lib/types'
import { pageFor } from './snapshot'
import type { CityPlus } from './types'

const NAMES = [
  'Dilnoza Karimova', 'Aziz Rahimov', 'Malika Tursunova', 'Jasur Aliyev', 'Nodira Saidova',
  'Bekzod Umarov', 'Sevara Yusupova', 'Timur Nazarov', 'Kamola Ergasheva', 'Otabek Islomov',
  'Madina Qodirova', 'Sardor Hasanov',
]
const DOING: Record<string, string[]> = {
  '/studio': ['Dubbing UZ → EN', 'Uploading a video', 'Dubbing RU → UZ', 'Dubbing EN → ES'],
  '/realtime': ['Live call · Uzbek', 'Live call · English', 'Live call · Russian'],
  '/tts': ['Generating speech', 'Generating speech · Uzbek'],
  '/developers': ['Creating an API key', 'Reading the API reference'],
  '/works': ['Watching a dub', 'Downloading a video'],
  '/plans': ['Buying a credit pack', 'Comparing plans'],
  '/docs': ['Reading the docs'],
  '/settings': ['Changing their voice', 'In settings'],
}
const PATHS = Object.keys(DOING)
const PACKS = [
  { d: 'Starter pack · 500 credits', c: 900, credits: 500 },
  { d: 'Creator pack · 2,000 credits', c: 2900, credits: 2000 },
  { d: 'Studio Pro · monthly', c: 4900, credits: 6000 },
  { d: 'Studio Max · monthly', c: 9900, credits: 15000 },
]

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

export function createDemo(from: string) {
  let t = Date.now()
  let nextId = 1000
  const iso = () => new Date(t).toISOString()

  const people = new Map<number, { name: string; path: string; doing: string; since: string }>()
  const signups: CityPlus['recentSignups'] = []
  const purchases: CityPlus['recentPurchases'] = []
  const logs: LogRow[] = []
  const today = {
    visitors: 214, appVisitors: 38, pageviews: 1180, signups: 11, purchases: 9,
    subscriptions: 3, tokenPacks: 6, tokensSold: 18_400, revenue: { usd: 87_400 } as Record<string, number>,
    pageVisits: { studio: 96, realtime: 54, tts: 41, developers: 12, works: 33, billing: 27, docs: 18, settings: 9 },
    featureUses: { video: 48, live: 21, tts: 30 },
  }
  let allTime = 1_284_350
  let anon = 6

  const place = (id: number, name: string) => {
    const path = pick(PATHS)
    people.set(id, { name, path, doing: pick(DOING[path]), since: iso() })
  }
  NAMES.slice(0, 7).forEach((n, i) => place(i + 1, n))

  // A little history, so the feed is full from the first second.
  const ago = (min: number) => new Date(t - min * 60_000).toISOString()
  ;[
    [3, 'Malika Tursunova', 1], [9, 'Aziz Rahimov', 2], [21, 'Kamola Ergasheva', 0], [38, 'Timur Nazarov', 3],
  ].forEach(([min, name, k], i) => {
    const pack = PACKS[k as number]
    purchases.push({
      id: `seed${i}`, amountCents: pack.c, currency: 'usd', description: pack.d,
      kind: pack.d.includes('monthly') ? 'subscription' : 'tokens', createdAt: ago(min as number),
      user: { id: 100 + i, name: name as string, email: '' },
    })
  })
  ;[[6, 'Otabek Islomov'], [14, 'Madina Qodirova'], [27, 'Sardor Hasanov']].forEach(([min, name], i) =>
    signups.push({ id: 200 + i, name: name as string, email: '', createdAt: ago(min as number) }),
  )

  function step() {
    t = Date.now()
    const roll = Math.random()
    const ids = [...people.keys()]
    if (roll < 0.35 && ids.length) {
      // Someone moves to another page.
      const id = pick(ids)
      const p = people.get(id)!
      const path = pick(PATHS)
      const page = pageFor('app', path)
      if (page !== 'gate') today.pageVisits[page]++
      people.set(id, { ...p, path, doing: pick(DOING[path]), since: iso() })
    } else if (roll < 0.5) {
      // A purchase.
      const id = pick(ids.length ? ids : [1])
      const pack = pick(PACKS)
      const name = people.get(id)?.name ?? pick(NAMES)
      purchases.unshift({
        id: `demo${nextId++}`, amountCents: pack.c, currency: 'usd', description: pack.d,
        kind: pack.d.includes('monthly') ? 'subscription' : 'tokens', createdAt: iso(),
        user: { id, name, email: '' },
      })
      today.purchases++
      today.tokensSold += pack.credits
      today.revenue.usd += pack.c
      allTime += pack.c
    } else if (roll < 0.62) {
      // A new account, who lands in the Studio.
      const id = nextId++
      const name = pick(NAMES)
      signups.unshift({ id, name, email: '', createdAt: iso() })
      today.signups++
      if (people.size < 11) place(id, name)
    } else if (roll < 0.85 && ids.length) {
      // A finished dub / live session / speech.
      const id = pick(ids)
      const kind = pick(['dubbing.create', 'realtime.session', 'tts.generate'])
      const f = kind.startsWith('dub') ? 'video' : kind.startsWith('real') ? 'live' : 'tts'
      today.featureUses[f]++
      logs.unshift({
        id: `demo${nextId++}`, createdAt: iso(), actorId: id, actorEmail: null, actorRole: 'USER',
        action: kind, method: 'POST', path: `/${kind.replace('.', '/')}`, statusCode: 201,
        durationMs: 120, success: true, targetType: null, targetId: null, targetLabel: null,
        summary: '',
      })
    } else if (ids.length > 4) {
      people.delete(pick(ids))
    }
    anon = Math.max(2, anon + (Math.random() < 0.5 ? -1 : 1))
    today.visitors += Math.random() < 0.6 ? 1 : 0
    signups.splice(6)
    purchases.splice(6)
    logs.splice(60)
  }

  function city(): CityPlus {
    return {
      now: iso(),
      from,
      people: [
        ...[...people].map(([id, p]) => ({
          visitorId: `v${id}`, site: 'app', path: p.path, doing: p.doing, since: p.since,
          lastSeen: iso(), user: { id, name: p.name, email: '', role: 'USER' as const },
        })),
        ...Array.from({ length: anon }, (_, i) => ({
          visitorId: `anon${i}`, site: 'landing', path: '/', doing: null, since: iso(),
          lastSeen: iso(), user: null,
        })),
      ],
      today: { ...today, revenue: { ...today.revenue }, pageVisits: { ...today.pageVisits }, featureUses: { ...today.featureUses } },
      allTime: { revenue: { usd: allTime }, users: 3_412 + today.signups },
      recentSignups: [...signups],
      recentPurchases: [...purchases],
    }
  }

  const hourly = Array.from({ length: 24 }, (_, h) =>
    Math.round(30 + 50 * Math.sin(((h - 6) / 24) * Math.PI * 2) ** 2 + Math.random() * 20),
  )

  return { step, city, logs: () => [...logs], hourly: () => hourly }
}
