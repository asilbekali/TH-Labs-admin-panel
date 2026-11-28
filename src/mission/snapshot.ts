/**
 * Pure functions between the API and the screen: CityPlus + logs → Snapshot,
 * and two Snapshots → the LiveEvents that happened between them. No React, so
 * the same code serves real polling and the ?demo=1 generator.
 */
import type { LogRow } from '../lib/types'
import { BUILDINGS, DEFAULT_APP_PAGE, PATH_TO_PAGE, TZ_OFFSET_MIN } from './config'
import type {
  ActionIcon,
  CityPlus,
  Feature,
  FeedItem,
  LiveEvent,
  LiveUser,
  PageId,
  Snapshot,
  TermLine,
} from './types'

export const FEED_MAX = 7
export const TERMINAL_MAX = 30

/* -------------------------------- wording -------------------------------- */

/** "Dilnoza Karimova" → "Dilnoza K." — never an email on a public screen. */
export function shortName(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Someone'
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0]
}

export function initials(name: string) {
  const parts = name.replace('.', '').split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function formatMoney(cents: number, currency: string, withCents = false) {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: withCents ? 2 : 0,
    maximumFractionDigits: withCents ? 2 : 0,
  })
}

export function timeAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86_400)} d ago`
}

/** 00:00 today in the office's timezone, as an ISO instant. */
export function startOfOfficeDay(now: number) {
  const off = TZ_OFFSET_MIN * 60_000
  return new Date(Math.floor((now + off) / 86_400_000) * 86_400_000 - off).toISOString()
}

/* ------------------------------ classifying ------------------------------ */

export function pageFor(site: string, path: string): PageId | 'gate' {
  if (site === 'landing') return 'gate'
  return PATH_TO_PAGE.find(([prefix]) => path.startsWith(prefix))?.[1] ?? DEFAULT_APP_PAGE
}

/** Which feature a logged request or a "doing" sentence is about, if any. */
export function featureOf(text: string): Feature | null {
  if (/real.?time|live/i.test(text)) return 'live'
  if (/\btts\b|speech/i.test(text)) return 'tts'
  if (/dub|video/i.test(text)) return 'video'
  return null
}

const PAGE_ICON: Record<PageId | 'gate', ActionIcon> = {
  studio: 'video',
  realtime: 'mic',
  tts: 'speech',
  developers: 'code',
  works: 'play',
  billing: 'card',
  docs: 'docs',
  settings: 'settings',
  gate: 'play',
}

const PAGE_IDLE: Record<PageId | 'gate', string> = {
  studio: 'In the Studio',
  realtime: 'Real-time dubbing',
  tts: 'Text to speech',
  developers: 'On the API page',
  works: 'Watching their works',
  billing: 'Looking at plans',
  docs: 'Reading the docs',
  settings: 'In settings',
  gate: 'On th-labs.uz',
}

export function iconFor(action: string, page: PageId | 'gate'): ActionIcon {
  if (/sign(ed)? ?up|joined|welcome/i.test(action)) return 'sparkles'
  if (/buy|bought|pack|checkout|subscri/i.test(action)) return 'card'
  if (/\bapi\b|key/i.test(action)) return 'code'
  const f = featureOf(action)
  if (f === 'live') return 'mic'
  if (f === 'tts') return 'speech'
  if (f === 'video') return 'video'
  return PAGE_ICON[page]
}

/* -------------------------------- building ------------------------------- */

export function emptyPages(): Record<PageId, number> {
  return Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])) as Record<PageId, number>
}

/** Dollars when there are any — currencies are never added together. */
export function mainCurrency(revenue: Record<string, number> | undefined) {
  if (!revenue || 'usd' in revenue) return 'usd'
  return Object.entries(revenue).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'usd'
}

export interface Extras {
  totalUsers: number | null
  /** Hourly totals from /admin/logs/stats, oldest first. */
  hourly: number[] | null
  /** Today's log rows (capped by the API) plus whatever the stream added. */
  logs: LogRow[]
  now: number
}

export function toSnapshot(city: CityPlus, x: Extras): Snapshot {
  const currency = mainCurrency(city.today.revenue)
  const from = Date.parse(city.from)

  // Who is who, for naming log rows without showing an email.
  const names = new Map<number, string>()
  for (const s of city.recentSignups) names.set(s.id, shortName(s.name))
  for (const p of city.recentPurchases) names.set(p.user.id, shortName(p.user.name))
  for (const p of city.people) if (p.user) names.set(p.user.id, shortName(p.user.name))

  const onlineUsers: LiveUser[] = city.people
    .filter((p) => p.user)
    .map((p) => {
      const page = pageFor(p.site, p.path)
      const action = p.action || p.doing || PAGE_IDLE[page]
      return {
        id: String(p.user!.id),
        name: shortName(p.user!.name),
        page,
        action,
        icon: p.icon ?? iconFor(action, page),
        updatedAt: p.since,
      }
    })

  const livePages = emptyPages()
  for (const p of city.people) {
    const page = pageFor(p.site, p.path)
    if (page !== 'gate') livePages[page]++
  }
  const reported = city.today.pageVisits
  const pageVisitsToday = reported ? { ...emptyPages(), ...reported } : livePages

  const todayLogs = x.logs.filter((r) => r.success && Date.parse(r.createdAt) >= from)
  const counted: Record<Feature, number> = { video: 0, live: 0, tts: 0 }
  for (const r of todayLogs) {
    const f = featureOf(`${r.action} ${r.path}`)
    if (f) counted[f]++
  }
  const featureUsesToday = { ...counted, ...city.today.featureUses }

  const feed: FeedItem[] = [
    ...city.recentSignups.map<FeedItem>((s) => ({
      id: `s${s.id}`,
      userId: String(s.id),
      kind: 'joined',
      name: shortName(s.name),
      text: 'Created an account',
      tag: 'Joined',
      at: s.createdAt,
    })),
    ...city.recentPurchases.map<FeedItem>((p) => ({
      id: `p${p.id}`,
      userId: String(p.user.id),
      kind: 'purchase',
      name: shortName(p.user.name),
      text: p.description || (p.kind === 'subscription' ? 'Subscription' : 'Credit pack'),
      amount: p.amountCents,
      tag: 'Purchase',
      at: p.createdAt,
    })),
    ...todayLogs
      .filter((r) => featureOf(`${r.action} ${r.path}`))
      .map<FeedItem>((r) => ({
        id: `l${r.id}`,
        userId: r.actorId != null ? String(r.actorId) : undefined,
        kind: 'dubbed',
        name: (r.actorId != null && names.get(r.actorId)) || 'A user',
        text: FEATURE_DONE[featureOf(`${r.action} ${r.path}`)!],
        tag: 'Dubbed',
        at: r.createdAt,
      })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, FEED_MAX)

  const hourly = x.hourly ? x.hourly.slice(-24) : null

  // Every audited request, as a terminal line. The action is stable and never
  // holds an id; the summary can hold an email, so it is not shown.
  const terminal: TermLine[] = x.logs.slice(0, TERMINAL_MAX).map((r) => ({
    id: `l${r.id}`,
    at: r.createdAt,
    tag: r.method,
    who: (r.actorId != null && names.get(r.actorId)) || (r.actorRole ? r.actorRole.toLowerCase() : 'system'),
    text: r.action,
    meta: `${r.statusCode} · ${r.durationMs}ms`,
    ok: r.success,
  }))

  return {
    currency,
    revenueAllTime: city.allTime ? (city.allTime.revenue[currency] ?? 0) : null,
    earnedToday: city.today.revenue[currency] ?? 0,
    purchasesToday: city.today.purchases,
    creditsSoldToday: city.today.tokensSold,
    visitorsToday: city.today.visitors,
    newAccountsToday: city.today.signups,
    totalUsers: city.allTime?.users ?? x.totalUsers,
    peopleNow: city.people.length,
    websiteNow: city.people.filter((p) => p.site === 'landing').length,
    pageVisitsToday,
    pageVisitsAreLive: !reported,
    featureUsesToday,
    activity24h: hourly && hourly.length ? [...Array(24 - hourly.length).fill(0), ...hourly] : null,
    onlineUsers,
    feed,
    terminal,
  }
}

const FEATURE_DONE: Record<Feature, string> = {
  video: 'Dubbed a video',
  live: 'Ran a real-time dub',
  tts: 'Generated speech',
}

/** The building with the most visits today (or people now, as a fallback). */
export function busiestPage(s: Snapshot | null): PageId | null {
  if (!s) return null
  let best: PageId | null = null
  for (const b of BUILDINGS) {
    if (s.pageVisitsToday[b.id] > (best ? s.pageVisitsToday[best] : 0)) best = b.id
  }
  return best
}

/** A city event as a terminal line; null for ones the log already shows. */
export function eventLine(e: LiveEvent, key: number, currency: string): TermLine | null {
  const place = (p?: string) =>
    p === 'gate' ? 'th-labs.uz' : (BUILDINGS.find((b) => b.id === p)?.name ?? p ?? '')
  const base = { id: `e${key}`, at: e.at, who: e.user.name, ok: true }
  switch (e.type) {
    case 'presence':
      return e.from === 'gate' && e.to !== 'gate'
        ? { ...base, tag: 'ARRIVE', text: `opened ${place(e.to)} · ${e.user.action}` }
        : e.from === e.to
          ? { ...base, tag: 'DOING', text: e.user.action }
          : { ...base, tag: 'MOVE', text: `${place(e.from)} → ${place(e.to)} · ${e.user.action}` }
    case 'leave':
      return { ...base, tag: 'LEAVE', text: `left ${place(e.from)}` }
    case 'signup':
      return { ...base, tag: 'JOIN', text: 'created an account' }
    case 'purchase':
      return {
        ...base,
        tag: 'BUY',
        text: `bought ${e.pack ?? 'a pack'}`,
        meta: e.amount != null ? formatMoney(e.amount, currency, true) : undefined,
      }
    default:
      return null
  }
}

/* --------------------------------- diffing ------------------------------- */

/**
 * What happened between two snapshots. The first snapshot of a session has
 * no `prev`, and what is already there then is not news.
 */
export function diff(prev: Snapshot | null, next: Snapshot): LiveEvent[] {
  if (!prev) return []
  const at = new Date().toISOString()
  const out: LiveEvent[] = []
  const before = new Map(prev.onlineUsers.map((u) => [u.id, u]))
  const after = new Map(next.onlineUsers.map((u) => [u.id, u]))

  for (const u of next.onlineUsers) {
    const was = before.get(u.id)
    if (!was || was.page !== u.page || was.action !== u.action) {
      out.push({ type: 'presence', user: u, from: was?.page ?? 'gate', to: u.page, at })
    }
  }
  for (const u of prev.onlineUsers) {
    if (!after.has(u.id)) out.push({ type: 'leave', user: u, from: u.page, to: 'gate', at })
  }

  const seen = new Set(prev.feed.map((f) => f.id))
  const oldest = prev.feed.length ? Date.parse(prev.feed[prev.feed.length - 1].at) : 0
  for (const f of next.feed) {
    // Older than the old list's tail → it only surfaced because rows shifted.
    if (seen.has(f.id) || Date.parse(f.at) < oldest) continue
    const user = (f.userId && after.get(f.userId)) || {
      id: f.id,
      name: f.name,
      page: 'gate' as const,
      action: f.text,
      icon: f.kind === 'purchase' ? ('card' as const) : f.kind === 'joined' ? ('sparkles' as const) : ('video' as const),
      updatedAt: f.at,
    }
    if (f.kind === 'purchase') out.push({ type: 'purchase', user, amount: f.amount, pack: f.text, at })
    else if (f.kind === 'joined') out.push({ type: 'signup', user, at })
    else out.push({ type: 'dub', user, feature: featureOf(f.text) ?? 'video', at })
  }
  return out
}
