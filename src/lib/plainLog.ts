import { ApiError, endpoints } from './api'
import type { LogPage, LogQuery, LogRow } from './types'

/**
 * The activity log in plain words: "Aziza updated the PRO plan." The API
 * already writes each action as a short sentence; here it gets a name, a
 * reason when it failed, and repeated actions become one line.
 */

export interface PlainEntry {
  key: string
  who: string
  /** "updated the PRO plan" */
  did: string
  ok: boolean
  /** Why it did not work, in words. */
  reason: string | null
  /** How many times in a row. */
  times: number
  at: string
  kind: LogKind
}

export type LogKind = 'account' | 'money' | 'company' | 'dubbing' | 'message' | 'staff'

const KINDS: Array<[RegExp, LogKind]> = [
  [/^(billing|payment|promo|octo)/, 'money'],
  [/^(b2b|org|company)/, 'company'],
  [/^(dub|speech|editor|realtime|work|tts|language)/, 'dubbing'],
  [/^(feedback|mail|email|community)/, 'message'],
  [/^(admin|user\.role)/, 'staff'],
]
export const kindOf = (action: string): LogKind => KINDS.find(([re]) => re.test(action))?.[1] ?? 'account'

/** Things the website does by itself; never something a person decided to do. */
const BACKGROUND = /^(auth\.(refresh|handoff|legal)|payment\.notify|dub\.check|realtime\.session\.end)|\.(get|post|put|patch|delete)$/
export const isBackground = (row: LogRow) => BACKGROUND.test(row.action)

function reasonOf(row: LogRow): string {
  // Nest sends { message: 'text' | ['text', …], statusCode, error }.
  const error = row.meta?.error
  const message = error && typeof error === 'object' ? (error as { message?: unknown }).message : error
  const said = Array.isArray(message) ? undefined : message
  // A message the API wrote for people. Codes and stack traces are not for here.
  if (typeof said === 'string' && said.length < 160 && /\s/.test(said) && !/exception|prisma|undefined|https?:|[{}<>]/i.test(said)) return said.replace(/([^.!?])$/, '$1.')
  switch (row.statusCode) {
    case 400:
    case 422:
      return 'Something was filled in wrong.'
    case 401:
      return row.action.startsWith('auth.') ? 'The email or password was wrong.' : 'They were signed out and had to sign in again.'
    case 402:
      return 'There were not enough tokens.'
    case 403:
      return 'They are not allowed to do this.'
    case 404:
      return 'It does not exist any more.'
    case 409:
      return 'It clashes with something that already exists.'
    case 413:
      return 'The file was too big.'
    case 429:
      return 'Too many tries in a short time.'
    default:
      return row.statusCode >= 500 ? 'Our server had a problem. Tell the engineers.' : 'It was refused.'
  }
}

const BASE: Record<string, string> = { sent: 'send', bought: 'buy', gave: 'give', left: 'leave', set: 'set', took: 'take', paid: 'pay', made: 'make', put: 'put', read: 'read', said: 'say', went: 'go', reset: 'reset', split: 'split', resent: 'resend' }
const ENDS_IN_E = new Set(['creat', 'updat', 'delet', 'remov', 'invit', 'chang', 'charg', 'approv', 'declin', 'sav', 'triag', 'us', 'clos', 'resum', 'archiv', 'complet', 'renam', 'activat', 'deactivat', 'reactivat', 'generat', 'mov', 'hid', 'not', 'issu', 'purchas', 'subscrib', 'revok', 'eras', 'exchang', 'pric', 'schedul', 'shar'])

/** "Signed in" → "tried to sign in". A word it does not know gives "tried this: …". */
export function tried(did: string): string {
  const [first, ...rest] = did.split(' ')
  const w = first.toLowerCase()
  let base = BASE[w]
  if (!base && w.endsWith('ied')) base = `${w.slice(0, -3)}y`
  if (!base && w.endsWith('ed')) {
    const stem = w.slice(0, -2)
    base = ENDS_IN_E.has(stem) ? `${stem}e` : /([bglnptr])\1$/.test(stem) && !/(add|sell|call|install)$/.test(stem) ? stem.slice(0, -1) : stem
  }
  return base ? `tried to ${[base, ...rest].join(' ')}` : `tried this: ${did}`
}

/** "Updated the plan" → "updated the plan", but "AI dubbing …" stays. */
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

export function whoOf(row: LogRow, names: ReadonlyMap<number, string>): string {
  if (row.actorId != null && names.get(row.actorId)) return names.get(row.actorId)!
  if (row.actorEmail) return row.actorEmail
  // Nobody is signed in yet, but they typed who they are.
  const typed = (row.meta?.body as { email?: unknown } | undefined)?.email
  if (typeof typed === 'string' && typed.includes('@')) return typed
  return row.action.startsWith('auth.') || row.action.startsWith('user.signup') || row.action.startsWith('community') ? 'A visitor' : 'The system'
}

/** Newest first in, newest first out. */
export function toPlain(rows: LogRow[], names: ReadonlyMap<number, string>): PlainEntry[] {
  const out: PlainEntry[] = []
  for (const row of rows) {
    if (isBackground(row)) continue
    const entry: PlainEntry = {
      key: row.id,
      who: whoOf(row, names),
      did: row.success ? lower(row.summary.trim().replace(/\.$/, '')) : tried(lower(row.summary.trim().replace(/\.$/, ''))),
      ok: row.success,
      reason: row.success ? null : reasonOf(row),
      times: 1,
      at: row.createdAt,
      kind: kindOf(row.action),
    }
    const last = out[out.length - 1]
    if (last && last.who === entry.who && last.did === entry.did && last.ok === entry.ok && last.reason === entry.reason && dayOf(last.at) === dayOf(entry.at)) last.times++
    else out.push(entry)
  }
  return out
}

export const dayOf = (iso: string) => new Date(iso).toDateString()

export function dayLabel(day: string, now = new Date()): string {
  if (day === now.toDateString()) return 'Today'
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  if (day === y.toDateString()) return 'Yesterday'
  return new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** What people did. An API from before `people` and `staff` gets the question without them. */
export async function peopleLog(query: LogQuery, signal?: AbortSignal): Promise<LogPage> {
  try {
    return await endpoints.logs({ ...query, people: true }, signal)
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 400) throw e
    const { people: _people, staff: _staff, ...old } = query
    return endpoints.logs(old, signal)
  }
}
