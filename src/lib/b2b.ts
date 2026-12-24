import type { OrgMemberStatus, OrgOrderStatus, OrgProduct, OrgStatus } from './types'

export const PRODUCT_LABEL: Record<OrgProduct, string> = {
  REALTIME: 'Real-time dubbing',
  AI_DUBBING: 'AI dubbing',
}

/** A company's deal. An older API sends none: it sold real-time only. */
export function productsOf(org: { products?: OrgProduct[] }): OrgProduct[] {
  return org.products ?? ['REALTIME']
}

/** "$0.15/min of video · $9.00/hour of video" */
export function formatVideoPrice(cents: number | null | undefined): string {
  if (typeof cents !== 'number') return '—'
  const usd = (c: number) => (c / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
  return `${usd(cents)}/min of video · ${usd(cents * 60)}/hour of video`
}

/**
 * B2B units. The API stores real-time wallets in seconds and shows companies
 * tokens: 10 tokens = 1 minute, so one token is 6 seconds.
 */
export const SECONDS_PER_TOKEN = 6
export const TOKENS_PER_MINUTE = 10

/** Seconds → whole tokens, rounded DOWN, exactly as the API does. */
export function secondsToTokens(seconds: number): number {
  return Math.floor(seconds / SECONDS_PER_TOKEN)
}

/**
 * Reads one amount as tokens from a /admin/b2b response.
 *
 * The staff interceptor turns `poolSeconds` into `poolTokens` but leaves
 * `secondsLeft` alone (its match is case-sensitive), so a field may arrive in
 * either unit. Prefer the tokens key; fall back to converting the seconds key.
 * Written so a backend fix that renames the field later needs no panel change.
 */
export function tokensFrom(
  record: object | null | undefined,
  tokensKey: string,
  secondsKey: string,
): number | null {
  if (!record) return null
  const r = record as Record<string, unknown>
  const t = r[tokensKey]
  if (typeof t === 'number' && Number.isFinite(t)) return t
  const s = r[secondsKey]
  if (typeof s === 'number' && Number.isFinite(s)) return secondsToTokens(s)
  return null
}

/** 25 → "$15.00/hour · $0.25/min": how staff talk about a company's price. */
export function formatHourly(cents: number | null | undefined): string {
  if (typeof cents !== 'number') return '—'
  const usd = (c: number) =>
    (c / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
  return `${usd(cents * 60)}/hour · ${usd(cents)}/min`
}

/** "$0.20/min · $0.02/token" */
export function formatPricePerMinute(cents: number | null | undefined): string {
  if (typeof cents !== 'number') return '—'
  const perMin = (cents / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  })
  const perToken = (cents / TOKENS_PER_MINUTE / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 3,
  })
  return `${perMin}/min · ${perToken}/token`
}

/** 0.83 → "83%" */
export function formatMargin(margin: number | null | undefined): string {
  if (typeof margin !== 'number' || Number.isNaN(margin)) return '—'
  return `${Math.round(margin * 1000) / 10}%`
}

/** "+600 tokens" / "−300 tokens" with a real minus sign. */
export function signedTokens(tokens: number): string {
  const abs = Math.abs(tokens).toLocaleString()
  return `${tokens < 0 ? '−' : '+'}${abs} tokens`
}

export const ORG_STATUS_TONE: Record<OrgStatus, string> = {
  TRIAL: 'blue',
  ACTIVE: 'green',
  SUSPENDED: 'red',
}

export const MEMBER_STATUS_TONE: Record<OrgMemberStatus, string> = {
  INVITED: 'amber',
  ACTIVE: 'green',
  DEACTIVATED: '',
}

export const ORDER_STATUS_TONE: Record<OrgOrderStatus, string> = {
  DRAFT: '',
  AWAITING_PAYMENT: 'amber',
  PAID: 'green',
  EXPIRED: '',
  CANCELLED: '',
  REFUNDED: 'violet',
}

export const ORDER_STATUS_LABEL: Record<OrgOrderStatus, string> = {
  DRAFT: 'Draft',
  AWAITING_PAYMENT: 'Awaiting payment',
  PAID: 'Paid',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
}

export const POOL_REASON_LABEL: Record<string, string> = {
  ORDER_GRANT: 'Order paid',
  MOVE_TO_MEMBER: 'Given to employee',
  MOVE_FROM_MEMBER: 'Taken back from employee',
  ADMIN_ADJUSTMENT: 'Staff adjustment',
  REFUND: 'Refund',
  DUB_SPEND: 'Video dubbed',
  LIVE_SPEND: 'Live session by the owner',
  LIVE_UNUSED: 'Unused live time returned',
}

/** Mark-paid applies to bank transfers that are awaiting payment or expired. */
export function canMarkPaid(o: { method: string | null; status: OrgOrderStatus }): boolean {
  return o.method === 'BANK_TRANSFER' && (o.status === 'AWAITING_PAYMENT' || o.status === 'EXPIRED')
}

export function methodLabel(m: string | null): string {
  if (m === 'BANK_TRANSFER') return 'Bank transfer'
  if (m === 'CARD') return 'Card'
  if (m === 'TEST') return 'Test (no payment)'
  return '—'
}

const PW_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
const PW_SYMBOLS = '!@#$%*?'

/**
 * A first password staff can read out over the phone: 14 characters from the
 * CSPRNG, no look-alikes (0/O, 1/l/I), one symbol. Mirrors the API's own
 * generatePassword in org.rules.ts.
 */
export function generatePassword(length = 14): string {
  const pick = (set: string) => {
    // Rejection sampling, so every character is equally likely.
    const limit = 256 - (256 % set.length)
    const buf = new Uint8Array(1)
    do crypto.getRandomValues(buf)
    while (buf[0] >= limit)
    return set[buf[0] % set.length]
  }
  const chars = Array.from({ length: length - 1 }, () => pick(PW_ALPHABET))
  const at = Math.floor(Math.random() * length)
  chars.splice(at, 0, pick(PW_SYMBOLS))
  return chars.join('')
}

export const TOKENS_PER_HOUR = 600

/** What agreed hours mean for the company, under the field where staff type them. */
export function agreedHoursHint(agreed: number | null | undefined, priceCents: number | null | undefined): string {
  if (!agreed) return 'Optional. Every purchase must then cover at least these hours.'
  const money = priceCents ? `, ${((agreed * 60 * priceCents) / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}` : ''
  return `Every purchase is at least ${agreed.toLocaleString()} hours (${(agreed * TOKENS_PER_HOUR).toLocaleString()} tokens${money}). To buy less, the company asks you first.`
}
