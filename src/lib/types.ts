/**
 * Types mirroring the TH-LABS account API (NestJS, every path under /v1).
 *
 * These follow the verified contract in the build brief rather than the
 * published Swagger, which leaves most response bodies as untyped
 * `200 description: ''`. Where a shape is documented it is typed exactly;
 * where it is an envelope the API has never pinned down (list wrappers,
 * ledger rows) the UI reads defensively instead of assuming.
 */

export type Role = 'USER' | 'GUEST' | 'ADMIN' | 'SUPERADMIN'

export const ROLES: Role[] = ['USER', 'GUEST', 'ADMIN', 'SUPERADMIN']

/** What each role is, for people. */
export const ROLE_MEANS: Record<Role, string> = {
  USER: 'A customer. Cannot open this panel.',
  GUEST: 'Sees the progress dashboard and mission control. Cannot change anything.',
  ADMIN: 'Runs the panel. Cannot change other staff accounts.',
  SUPERADMIN: 'Can do everything, also change and remove staff accounts.',
}

/**
 * Roles permitted to sign in to this panel.
 *
 * The API's guard treats SUPERADMIN as satisfying every role, so staff checks
 * must always be "ADMIN or SUPERADMIN" — never `role === 'ADMIN'`.
 */
export const STAFF_ROLES: Role[] = ['ADMIN', 'SUPERADMIN']

/** Staff, and guests who may only look. */
export function canOpenPanel(role: unknown): role is Role {
  return isStaffRole(role) || role === 'GUEST'
}

export function isStaffRole(role: unknown): role is Role {
  return role === 'ADMIN' || role === 'SUPERADMIN'
}

export interface AuthUser {
  id: number
  email: string
  name: string
  role: Role
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  user: AuthUser
}

/* -------------------------------------------------------------------------- */
/* Users                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * A row from GET /v1/users/all-users-data.
 *
 * There is no pagination or search on that endpoint — it returns every user in
 * one payload, so the Users screen filters and pages client-side.
 */
/** What a company can have a deal for. Also what a private account has used. */
export type OrgProduct = 'REALTIME' | 'AI_DUBBING'

export interface ApiUser {
  /** B2C = a private account, B2B = the account of a company or its employee. List only. */
  accountType?: 'B2C' | 'B2B'
  /** Set for a B2B account. */
  company?: { id: string; name: string; role: 'OWNER' | 'MEMBER' } | null
  /** B2B: the company's deal. B2C: what the person has used so far. */
  products?: OrgProduct[]
  id: number
  email: string
  name: string
  role: Role
  /** AI-dubbing tokens. Older API builds called this `credits`. */
  dubCredits?: number
  /** Legacy name for `dubCredits` — read through `dubTokensOf`. */
  credits?: number
  /** Bought seconds of real-time dubbing. Never pays for a dub. */
  realtimeSeconds?: number
  /** One-time real-time free trial still unused, in seconds. */
  realtimeTrialSecondsLeft?: number
  realtimeUnlimited?: boolean
  freeDubUsed?: boolean
  lsCustomerId?: string | null
  createdAt: string
  updatedAt?: string
  [key: string]: unknown
}

/**
 * The two wallets. They never pay for each other:
 *  - DUB: AI dubbing of uploaded videos, in tokens (`dubCredits`).
 *  - REALTIME: live calls and the Chrome extension, in SECONDS (`realtimeSeconds`).
 */
export type Wallet = 'DUB' | 'REALTIME'

export const WALLET_LABEL: Record<Wallet, string> = {
  DUB: 'AI dubbing',
  REALTIME: 'Real-time dubbing',
}

/** The API lowercases it on the public catalogue (`"dub"`), so normalise. */
export function walletOf(value: unknown): Wallet {
  return String(value ?? '').toUpperCase() === 'REALTIME' ? 'REALTIME' : 'DUB'
}

/** Octo settles card payments only in these (its notification `currency`). */
export const OCTO_CURRENCIES = ['UZS', 'USD']

/**
 * Whether a pack can actually be bought. Every purchase goes through Octo
 * Bank: the API sends Octo a request for this pack's amount and Octo creates
 * and settles the transaction. There is nothing to attach, so a pack sells
 * when it has a price Octo can charge. Derived here rather than read from
 * `configured`, which older API builds computed from Lemon Squeezy fields.
 */
export function packIsWired(pack: CreditPack): boolean {
  // A zero price would ask Octo for total_sum 0, which it cannot charge.
  const currency = String(pack.currency || 'USD').toUpperCase()
  return pack.priceCents > 0 && OCTO_CURRENCIES.includes(currency)
}

/** A plan sells through Octo ({ wallet: "PLAN", tier, cycle }) once it has a price. */
export function planIsWired(plan: BillingPlan): boolean {
  return plan.sellable && plan.priceCents > 0
}

/** AI-dubbing tokens, whichever field name this API build uses. */
export function dubTokensOf(user: Pick<ApiUser, 'dubCredits' | 'credits'>): number | null {
  if (typeof user.dubCredits === 'number') return user.dubCredits
  if (typeof user.credits === 'number') return user.credits
  return null
}

export interface UsersCountResponse {
  usersCount: number
}

export interface CreateUserInput {
  name: string
  email: string
  password: string
}

export interface UpdateUserInput {
  name?: string
  email?: string
  password?: string
}

/** One gift is capped by the API — a typo guard, not a pricing limit. */
export const GIFT_CREDITS_MAX = 100_000

/** POST /v1/admin/billing/users/:id/credits — SUPERADMIN only. */
export interface GiftCreditsInput {
  /** 1–GIFT_CREDITS_MAX. Tokens for DUB, SECONDS for REALTIME. */
  credits: number
  /** Stored on the ledger entry, which the user sees in their own history. */
  note?: string
  /** The API defaults to DUB. */
  wallet?: Wallet
}

export interface GiftCreditsResult {
  user: Pick<ApiUser, 'id' | 'email' | 'name'>
  /** Tokens for DUB, seconds for REALTIME. */
  granted: number
  wallet?: Wallet | Lowercase<Wallet>
  /** That wallet's balance after the gift. */
  balance: number
}

/* -------------------------------------------------------------------------- */
/* Admin accounts — the `Admin` table, NOT the accounts that sign in here      */
/* -------------------------------------------------------------------------- */

export interface Admin {
  id: number
  email: string
  name: string
  role: Role
  createdAt: string
  [key: string]: unknown
}

export interface CreateAdminInput {
  name: string
  email: string
  password: string
  role?: Role
}

export interface UpdateAdminInput {
  name?: string
  email?: string
  password?: string
  role?: Role
}

/* -------------------------------------------------------------------------- */
/* Community — landing-page signups                                            */
/* -------------------------------------------------------------------------- */

export interface CommunityMember {
  id: number | string
  userName?: string
  email?: string
  createdAt?: string
  [key: string]: unknown
}

/** POST /v1/community — both fields required. The join endpoint is public. */
export interface CreateCommunityInput {
  userName: string
  email: string
}

export interface UpdateCommunityInput {
  userName?: string
  email?: string
}

/* -------------------------------------------------------------------------- */
/* Billing — GET /v1/admin/billing/*                                           */
/* -------------------------------------------------------------------------- */

export interface BillingOverview {
  provider: 'lemonsqueezy' | string
  /**
   * THE critical flag. False means LEMONSQUEEZY_API_KEY is not set on the API,
   * so no order can be verified as paid and no purchase can ever grant
   * credits. Buy buttons are disabled on the site while it is false.
   */
  canGrantCredits: boolean
  /**
   * Set this as every Lemon Squeezy product's redirect / confirmation button
   * link, so the buyer is brought straight back and credited in seconds.
   */
  successUrl: string | null
  /** Lemon Squeezy needs no webhook — purchases are found by polling its API. */
  webhook?: { required: boolean; note: string }
  plans: { total: number; sellable: number; unconfigured: string[] }
  creditPacks: { total: number; active: number; unconfigured: string[] }
  qualityCost: Record<string, number>
  tariff: { creditsPerMinute: number; qualityMultiplier: Record<string, number> }
  /**
   * Real-time minutes sell through Octo (octo.uz). Every field is optional so
   * the panel keeps working on an API build that does not report it yet; see
   * docs/backend-octo-prompt.md for the contract.
   */
  octo?: {
    /** OCTO_SHOP_ID and OCTO_SECRET set — without them no checkout can be created. */
    configured?: boolean
    /** True while payments are created with `test: true` — nobody is charged. */
    testMode?: boolean
    /** Where Octo must POST payment notifications; also set in the Octo cabinet. */
    notifyUrl?: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface BillingPlan {
  id: string
  tier: string
  cycle: string
  priceCents: number
  creditsGranted: number
  grantDays: number
  grantsPerPeriod: number
  /** `https://<store>.lemonsqueezy.com/checkout/buy/<uuid>` — what Buy opens. */
  checkoutUrl: string | null
  /** The LS variant that link sells. Paid orders are matched on it. */
  lsVariantId: string | null
  active: boolean
  /** False → the plan cannot be bought, whatever `active` says. Needs BOTH link and variant. */
  configured: boolean
  /** False for the FREE tier — nothing to sell. */
  sellable: boolean
  /** creditsGranted × grantsPerPeriod. */
  creditsPerPeriod: number
  [key: string]: unknown
}

/**
 * PATCH /v1/admin/billing/plans/:id — every field optional, send only what
 * changed. "" clears `checkoutUrl` / `lsVariantId`, taking the plan off sale
 * without deactivating it.
 */
export interface UpdatePlanInput {
  checkoutUrl?: string
  lsVariantId?: string
  priceCents?: number
  creditsGranted?: number
  grantDays?: number
  grantsPerPeriod?: number
  active?: boolean
}

/**
 * A one-time pack. Which provider sells it follows from its wallet:
 *  - DUB packs (pack_100 …) are Lemon Squeezy: `checkoutUrl` + `lsVariantId`.
 *  - REALTIME packs (realtime_10 …) are Octo: the API creates a payment from
 *    `priceCents` + `currency` at checkout, so there is no external id to attach.
 */
export interface CreditPack {
  id: string
  /** Permanent. It travels in the checkout's custom data and the history. */
  slug: string
  /** Tokens for a DUB pack, SECONDS for a REALTIME pack. */
  credits: number
  priceCents: number
  currency: string
  popular: boolean
  sortOrder: number
  checkoutUrl: string | null
  lsVariantId: string | null
  /** Absent on builds before the split; treat as DUB. Read through walletOf. */
  wallet?: Wallet | Lowercase<Wallet>
  active: boolean
  configured: boolean
  [key: string]: unknown
}

/**
 * Every billing write answers with the saved row plus a `warning` when it is
 * half wired up (a link without a variant id, or the reverse) — saved, but
 * still off sale.
 */
export interface BillingSaveResult<T> {
  row: T | null
  warning: string | null
}

/** Lemon Squeezy hosted checkout — mirrors the API's own validation. */
export const LS_CHECKOUT_URL_PATTERN =
  /^https:\/\/[a-z0-9-]+\.lemonsqueezy\.com\/(checkout\/)?buy\/[A-Za-z0-9-]+(\?[\w\-=&.%[\]]*)?$/

/** An LS variant id is digits only. */
export const LS_VARIANT_ID_PATTERN = /^\d{1,15}$/

export const SLUG_PATTERN = /^[a-z0-9_-]{3,60}$/

export interface CreateCreditPackInput {
  slug: string
  /** Tokens for DUB, SECONDS (a whole number of minutes) for REALTIME. */
  credits: number
  priceCents: number
  currency?: string
  popular?: boolean
  sortOrder?: number
  checkoutUrl?: string
  lsVariantId?: string
  /** The API defaults to DUB on create. */
  wallet?: Wallet
  active?: boolean
}

/** Same as create minus `slug`, which cannot be changed after creation. */
export type UpdateCreditPackInput = Omit<CreateCreditPackInput, 'slug'>

/* -------------------------------------------------------------------------- */
/* Activity log — GET /v1/admin/logs                                           */
/* -------------------------------------------------------------------------- */

/** Who did what to whom. Reads of the log are not themselves logged. */
export interface LogRow {
  id: string
  createdAt: string
  actorId: number | null
  actorEmail: string | null
  actorRole: Role | null
  /** Stable, never contains an id. Filtered by prefix: `billing` ⊃ `billing.*`. */
  action: string
  method: string
  path: string
  statusCode: number
  durationMs: number
  success: boolean
  targetType: 'user' | 'admin' | 'plan' | 'creditPack' | 'language' | string | null
  targetId: string | null
  /** The human-readable target — an email, a slug, a tier. */
  targetLabel: string | null
  summary: string
  /** Secrets arrive already `[redacted]`. */
  meta?: Record<string, unknown> | null
  ip?: string | null
  userAgent?: string | null
  [key: string]: unknown
}

export interface LogQuery {
  page?: number
  /** Server caps this at 200. */
  limit?: number
  actorId?: number | string
  actorEmail?: string
  role?: Role
  action?: string
  method?: string
  targetType?: string
  targetId?: string
  targetLabel?: string
  success?: boolean
  from?: string
  to?: string
  /** Searches summary, path, action, and both the actor and target emails. */
  q?: string
  /** Only what people did, not what the website does by itself. */
  people?: boolean
  /** Only what TH-Labs staff did. */
  staff?: boolean
}

export interface LogPage {
  rows: LogRow[]
  total: number
  page: number
  limit: number
}

export type StatsBucket = 'second' | 'minute' | 'hour' | 'day'

export interface LogStats {
  from: string
  to: string
  bucket: StatsBucket
  total: number
  counted: number
  /** True → the window held more events than were counted. Say so honestly. */
  truncated: boolean
  failed: number
  successRate: number
  avgDurationMs: number
  series: Array<{ at: string; total: number; failed: number }>
  topActions: Array<Record<string, unknown>>
  topActors: Array<Record<string, unknown>>
  [key: string]: unknown
}

/* -------------------------------------------------------------------------- */
/* Agent City — GET /v1/admin/city                                             */
/* -------------------------------------------------------------------------- */

/**
 * One open tab, from the site's and the Studio's presence beats. Live state
 * lives in the API's memory, so it is "who is here right now", not history.
 */
export interface CityPerson {
  visitorId: string
  /** "landing" is th-labs.uz itself; "app" is the signed-in Studio. */
  site: 'landing' | 'app' | string
  path: string
  /** Set by the page when it knows ("Dubbing intro.mp4 into Uzbek"). */
  doing: string | null
  /** When they arrived on this path. */
  since: string
  lastSeen: string
  /** null → an anonymous visitor. */
  user: { id: number; name: string; email: string; role: Role } | null
}

export interface CityToday {
  /** Distinct browsers on th-labs.uz. */
  visitors: number
  /** Distinct browsers in the signed-in Studio. */
  appVisitors: number
  pageviews: number
  signups: number
  purchases: number
  subscriptions: number
  tokenPacks: number
  /** Credits granted by purchases today. */
  tokensSold: number
  /** Cents per currency — never summed across currencies. */
  revenue: Record<string, number>
}

export interface CityResponse {
  now: string
  from: string
  people: CityPerson[]
  today: CityToday
  recentSignups: Array<{ id: number; name: string; email: string; createdAt: string }>
  recentPurchases: Array<{
    id: string
    amountCents: number
    currency: string
    description: string
    kind: 'subscription' | 'tokens'
    createdAt: string
    user: { id: number; name: string; email: string }
  }>
}

/* -------------------------------------------------------------------------- */
/* Health & languages — read-only                                              */
/* -------------------------------------------------------------------------- */

export interface HealthResponse {
  app: string
  version: string
  mode: string
  ffmpeg: boolean
  stages: Array<Record<string, unknown>>
  database: string
  pipeline: string
  [key: string]: unknown
}

export interface Language {
  code: string
  name: string
  native: string
  flag: string
  whisper: string
  nllb: string
  [key: string]: unknown
}

/* -------------------------------------------------------------------------- */
/* Feedback — GET/PATCH/DELETE /v1/feedback                                    */
/* -------------------------------------------------------------------------- */

/**
 * Triage state. `NEW` is the only one that means "nobody has looked at this",
 * so it is what the sidebar badge counts — see UNTRIAGED below.
 */
export type FeedbackStatus = 'NEW' | 'READ' | 'IN_PROGRESS' | 'RESOLVED' | 'SPAM'

export const FEEDBACK_STATUSES: FeedbackStatus[] = [
  'NEW',
  'READ',
  'IN_PROGRESS',
  'RESOLVED',
  'SPAM',
]

/** What the sender said the message is about. */
export type FeedbackKind = 'GENERAL' | 'BUG' | 'FEATURE' | 'PRICING' | 'QUALITY'

export const FEEDBACK_KINDS: FeedbackKind[] = ['GENERAL', 'BUG', 'FEATURE', 'PRICING', 'QUALITY']

/**
 * The status that still needs a human.
 *
 * Anything else has been seen by someone — even SPAM is a decision. So this is
 * the count the nav badge shows, and it is the one number that has to be right:
 * an inbox that under-reports is worse than no inbox at all.
 */
export const UNTRIAGED: FeedbackStatus = 'NEW'

export const STATUS_TONE: Record<FeedbackStatus, string> = {
  NEW: 'blue',
  READ: '',
  IN_PROGRESS: 'amber',
  RESOLVED: 'green',
  SPAM: 'red',
}

export const KIND_TONE: Record<FeedbackKind, string> = {
  GENERAL: '',
  BUG: 'red',
  FEATURE: 'violet',
  PRICING: 'amber',
  QUALITY: 'blue',
}

/**
 * One row from GET /v1/feedback.
 *
 * `name` and `email` are whatever the sender supplied, except for a signed-in
 * sender where the server overrides both from the bearer token — so they are
 * trustworthy for an account holder and self-reported for an anonymous one.
 * `userId` is what tells the two apart.
 */
export interface FeedbackRow {
  id: number
  name: string | null
  email: string | null
  subject: string | null
  message: string
  kind: FeedbackKind | string
  status: FeedbackStatus | string
  /** 1–5, optional — never demanded, so most rows have none. */
  rating: number | null
  /** Which page it was sent from. Diagnostics, not analytics. */
  pagePath: string | null
  /** Set only when the sender was signed in. null → anonymous. */
  userId: number | null
  /** Private staff note. Never shown to the sender. */
  adminNote: string | null
  userAgent: string | null
  createdAt: string
  updatedAt?: string
  [key: string]: unknown
}

export interface FeedbackQuery {
  page?: number
  /** Server caps this at 200; its own default is 25. */
  limit?: number
  status?: FeedbackStatus
  kind?: FeedbackKind
  /** Free text over subject, message, name and email. */
  q?: string
}

export interface FeedbackPage {
  rows: FeedbackRow[]
  total: number
  page: number
  limit: number
  /** Per-status totals when the API reports them — see toFeedbackPage. */
  counts: Partial<Record<FeedbackStatus, number>> | null
}

/** PATCH /v1/feedback/:id — both fields optional, send only what changed. */
export interface UpdateFeedbackInput {
  status?: FeedbackStatus
  adminNote?: string
}

/* -------------------------------------------------------------------------- */
/* Staff email — POST /v1/admin/mail                                           */
/* -------------------------------------------------------------------------- */

export interface MailRecipient {
  email: string
  /** Used for the greeting; the API falls back to the part before the @. */
  name?: string
}

/** Where an email's button may lead. The API turns it into the URL. */
export type MailCtaTarget = 'realtime' | 'studio' | 'plans' | 'site'

/** The parts of an email past its text. Absent ones never go on the wire. */
export interface MailExtras {
  /** Highlighted panel, e.g. a free allowance. */
  offer?: { title: string; note: string }
  /** Up to three. */
  highlights?: Array<{ title: string; text: string }>
  cta?: { label: string; target: MailCtaTarget }
  /** A launch or news rather than a reply: adds the opt-out footer. */
  announcement?: boolean
}

/** What a recipient sees — an email without its recipients. */
export interface MailContent extends MailExtras {
  subject: string
  /** Blank lines become paragraphs. */
  message: string
  /** Headline inside the card. The API defaults to a greeting. */
  heading?: string
}

/** ADMIN and SUPERADMIN. One branded email per recipient — nobody sees the list. */
export interface SendMailInput extends MailContent {
  /** 1–200. */
  recipients: MailRecipient[]
  /** Set when replying to a feedback message, for the activity log. */
  feedbackId?: number
}

export interface SendMailResult {
  total: number
  sent: number
  failed: Array<{ email: string; error: string }>
}

/** The API's own cap on one send. */
export const MAIL_RECIPIENT_LIMIT = 200

/* -------------------------------------------------------------------------- */
/* Price tokens — /v1/price-token                                              */
/* -------------------------------------------------------------------------- */

/**
 * The price-token controller is still a NestJS scaffold on the deployed API:
 * `GET /v1/price-token` answers with the string "This action returns all
 * priceToken" and both DTOs are declared with no properties at all. Typed as
 * unknown-shaped on purpose — there is no contract to mirror yet, and the
 * panel deliberately ships no screen for it rather than a form that posts an
 * empty body.
 */
export interface PriceToken {
  id?: number | string
  [key: string]: unknown
}

/* -------------------------------------------------------------------------- */
/* B2B companies — /v1/admin/b2b                                               */
/* -------------------------------------------------------------------------- */

/*
 * Units, read carefully — Swagger does not show this.
 *
 * Wallets are stored in SECONDS. /admin/b2b runs through the API's
 * StaffTokensInterceptor, which renames any key CONTAINING "Seconds" to
 * "…Tokens" (10 tokens = 1 minute) — but the match is case-sensitive, so keys
 * that START with "seconds" (secondsLeft, secondsSoldThisMonth,
 * secondsSoldLifetime) and the pool history's delta/balance stay in seconds.
 * Prices stay per MINUTE (cost and margin are per minute). Inputs that carry an
 * amount (adjust.tokens, pilotPoolTokens) are TOKENS.
 *
 * Read every amount through tokensFrom() in lib/b2b.ts rather than by key.
 */

export type OrgStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED'
export const ORG_STATUSES: OrgStatus[] = ['TRIAL', 'ACTIVE', 'SUSPENDED']
export type OrgRole = 'OWNER' | 'MEMBER'
export type OrgMemberStatus = 'INVITED' | 'ACTIVE' | 'DEACTIVATED'
export type OrgOrderStatus =
  | 'DRAFT'
  | 'AWAITING_PAYMENT'
  | 'PAID'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'REFUNDED'
export const ORG_ORDER_STATUSES: OrgOrderStatus[] = [
  'AWAITING_PAYMENT',
  'PAID',
  'EXPIRED',
  'CANCELLED',
  'REFUNDED',
]
export type OrgPaymentMethod = 'CARD' | 'BANK_TRANSFER' | 'TEST'

export interface B2bOverview {
  activeOrgs: number
  revenueThisMonthCents: number
  ordersPaidThisMonth: number
  /** Seconds (key starts with "seconds", so the interceptor leaves it). */
  secondsSoldThisMonth?: number
  tokensSoldThisMonth?: number
  bankTransfersAwaiting: { count: number; amountCents: number }
  /** Missing on an older API. */
  purchaseRequestsPending?: number
}

export interface OrgListItem {
  id: string
  name: string
  status: OrgStatus
  owner: { userId: number; name: string | null; email: string } | null
  seatsUsed: number
  seats: number
  /** The deal. Missing on an older API, which sold companies real-time only. */
  products?: OrgProduct[]
  /** Real-time price; null without a real-time deal. */
  pricePerMinuteCents: number | null
  dubbingPricePerMinuteCents?: number | null
  /** Hours every purchase must cover; null = no minimum. */
  agreedHoursPerMonth?: number | null
  dubbingAgreedHoursPerMonth?: number | null
  dubbingPoolTokens?: number
  /** Company balance plus what employees hold. */
  dubbingTokensLeft?: number
  /** True when this company has a negotiated price, not the global default. */
  customPrice: boolean
  /** Seconds — see the note above. */
  secondsLeft?: number
  tokensLeft?: number
  paidLifetimeCents: number
  createdAt: string
}

export interface OrgPage {
  items: OrgListItem[]
  total: number
  page: number
  limit: number
}

export interface OrgListQuery {
  page?: number
  limit?: number
  q?: string
  status?: OrgStatus
  product?: OrgProduct
}

export interface OrgMemberRow {
  userId: number
  name: string | null
  email: string
  role: OrgRole
  status: OrgMemberStatus
  department: string | null
  realtimeTokens?: number
  realtimeSeconds?: number
  /** AI dubbing tokens this employee has. */
  dubbingTokens?: number
}

export interface OrgOrderSummary {
  id: string
  number: number
  /** "#B-1042" */
  label: string
  status: OrgOrderStatus
  method: OrgPaymentMethod | null
  /** 'dub' = AI dubbing tokens. */
  wallet?: 'realtime' | 'dub'
  pricePerMinuteCents: number
  totalTokens?: number
  totalSeconds?: number
  listAmountCents: number
  discountCents: number
  amountCents: number
  currency: string
  createdAt: string
  expiresAt: string | null
  invoiceSentAt: string | null
  paidAt: string | null
}

export interface AdminOrgOrder extends OrgOrderSummary {
  org: { id: string; name: string }
  bankReference: string | null
  /** Octo's `octo_payment_UUID` for a card payment — what Octo support asks for. */
  octoPaymentUuid?: string | null
}

export interface AdminOrderPage {
  items: AdminOrgOrder[]
  total: number
  page: number
  limit: number
}

export interface AdminOrderQuery {
  page?: number
  limit?: number
  status?: OrgOrderStatus
  orgId?: string
}

export interface OrgPoolEntry {
  id: string
  /** Which company balance moved. */
  wallet?: 'REALTIME' | 'DUB'
  /** Seconds, signed — not converted by the interceptor. */
  delta: number
  /** Seconds. */
  balance: number
  /** ORDER_GRANT | MOVE_TO_MEMBER | MOVE_FROM_MEMBER | ADMIN_ADJUSTMENT | REFUND */
  reason: string
  refId: string | null
  note: string | null
  actorId: number | null
  createdAt: string
}

/** A company asking to buy less than its agreed hours, once. */
export interface PurchaseRequest {
  id: string
  org: { id: string; name: string }
  wallet: 'realtime' | 'dub'
  tokens: number
  note: string
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'CANCELLED' | 'USED'
  reply: string | null
  createdAt: string
  decidedAt: string | null
  agreedHours: number | null
  pricePerMinuteCents: number | null
  amountCents: number | null
  askedBefore: number
  allowedBefore: number
  purchasesLast90Days: number
  boughtLast90DaysTokens: number
}

export interface OrgDetail {
  id: string
  name: string
  legalName: string | null
  taxId: string | null
  country: string
  billingEmail: string | null
  status: OrgStatus
  products?: OrgProduct[]
  dubbingPricePerMinuteCents?: number | null
  /** Hours every purchase must cover; null = no minimum. */
  agreedHoursPerMonth?: number | null
  dubbingAgreedHoursPerMonth?: number | null
  dubbingPoolTokens?: number
  /** Company balance plus what employees hold. */
  dubbingTokensLeft?: number
  /** Free real-time test left; companies with AI dubbing only. */
  realtimeTestTokensLeft?: number
  dubbingLast30Days?: { usedTokens: number; dubs: number; valueAtPriceCents: number }
  /** Null = the global default; `effective.pricePerMinuteCents` is what applies. */
  pricePerMinuteCents: number | null
  seats: number
  /** Null = the global default. */
  maxTokensPerOrder: number | null
  allowCard: boolean
  allowBankTransfer: boolean
  poolTokens?: number
  poolSeconds?: number
  lowBalanceAlertTokens?: number
  weeklyReport: boolean
  internalNote: string | null
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  effective: {
    pricePerMinuteCents: number | null
    maxPoolTokensPerOrder?: number
    maxPoolSecondsPerOrder?: number
  }
  seatsUsed: number
  secondsLeft?: number
  tokensLeft?: number
  members: OrgMemberRow[]
  paidLifetimeCents: number
  secondsSoldLifetime?: number
  tokensSoldLifetime?: number
  last30Days: {
    usedTokens?: number
    usedSeconds?: number
    sessions: number
    /** What those minutes cost us. */
    costCents: number
    /** What they are worth at this company's price. */
    valueAtPriceCents: number
    /** 0..1 at this company's price. */
    margin: number
  }
  orders: OrgOrderSummary[]
  poolHistory: OrgPoolEntry[]
}

export interface CreateOrgInput {
  company: {
    name: string
    legalName?: string
    /** STIR */
    taxId?: string
    country?: string
    billingEmail?: string
  }
  owner: { name: string; email: string }
  agreement: {
    products: OrgProduct[]
    /** Real-time price per minute. Required with REALTIME. */
    pricePerMinuteCents?: number
    /** AI dubbing price per minute of video. Required with AI_DUBBING. */
    dubbingPricePerMinuteCents?: number
    pilotDubbingTokens?: number
    agreedHoursPerMonth?: number
    dubbingAgreedHoursPerMonth?: number
    seats: number
    maxTokensPerOrder?: number
    allowCard: boolean
    allowBankTransfer: boolean
    pilotPoolTokens?: number
    internalNote?: string
  }
}

export interface CreateOrgResult {
  organization: { id: string; name: string }
  ownerUserId: number
  /** True when an existing private account was made owner (no invite sent). */
  ownerLinked: boolean
}

export interface UpdateOrgInput {
  /** Adding one needs its price; removing one (SUPERADMIN) deletes its price. */
  products?: OrgProduct[]
  dubbingPricePerMinuteCents?: number
  /** ADMIN sets them once; SUPERADMIN changes or removes (null) them. */
  agreedHoursPerMonth?: number | null
  dubbingAgreedHoursPerMonth?: number | null
  name?: string
  legalName?: string
  taxId?: string
  billingEmail?: string
  /** null = back to the global default. */
  pricePerMinuteCents?: number | null
  seats?: number
  /** null = back to the global default. */
  maxTokensPerOrder?: number | null
  allowCard?: boolean
  allowBankTransfer?: boolean
  internalNote?: string
}

export interface AdjustInput {
  /** Which tokens; userId null = the company balance. */
  wallet?: 'realtime' | 'dub'
  /** Employee userId, or null for the company pool. */
  userId: number | null
  /** Signed tokens. ADMIN: at most ±9,000 per call. */
  tokens: number
  reason: string
}

export interface B2bSettings {
  defaultPricePerMinuteCents: number
  adminPriceFloorCents: number
  adminDubbingPriceFloorCents?: number
  costPerMinuteMilliCents: number
  maxTokensPerOrder: number
  stepTokens: number
  minOrderTokens: number
  bankTransferExpiryDays: number
  updatedById: number | null
  updatedAt: string
  /** 0..1 at the default price. */
  marginAtDefault: number
}

export type UpdateB2bSettingsInput = Partial<
  Pick<
    B2bSettings,
    | 'defaultPricePerMinuteCents'
    | 'adminPriceFloorCents'
    | 'adminDubbingPriceFloorCents'
    | 'costPerMinuteMilliCents'
    | 'maxTokensPerOrder'
    | 'stepTokens'
    | 'minOrderTokens'
    | 'bankTransferExpiryDays'
  >
>

/** ADMIN's cap per adjust call, in tokens (the API's 54,000 s). */
export const ADMIN_ADJUST_LIMIT_TOKENS = 9_000

/* -------------------------------------------------------------------------- */
/* Promo codes — /v1/admin/promo-codes                                         */
/* -------------------------------------------------------------------------- */

export type PromoScope = 'B2C' | 'B2B' | 'ALL'
/** Which product a code discounts. */
export type PromoProduct = 'ALL' | 'REALTIME' | 'AI_DUBBING'

export interface PromoCode {
  id: string
  /** Stored upper-case. */
  code: string
  percentOff: number
  scope: PromoScope
  /** Missing on an older API: works on everything. */
  product?: PromoProduct
  /** null = unlimited. */
  maxRedemptions: number | null
  perBuyerLimit: number
  startsAt: string | null
  expiresAt: string | null
  active: boolean
  note: string | null
  createdById: number
  createdAt: string
  updatedAt: string
  /** List only. */
  used?: number
  discountGivenCents?: number
}

export interface PromoRedemption {
  id: string
  /** "user:42" (B2C) or "org:<id>" (B2B). */
  buyerKey: string
  /** "realtime:<orderId>" or "org:<orderId>". */
  orderRef: string
  discountCents: number
  createdAt: string
}

export interface PromoCodeDetail extends PromoCode {
  /** Latest 200. */
  redemptions: PromoRedemption[]
}

export interface CreatePromoInput {
  code: string
  percentOff: number
  scope?: PromoScope
  product?: PromoProduct
  maxRedemptions?: number
  perBuyerLimit?: number
  startsAt?: string
  expiresAt?: string
  note?: string
}

/** The code and its percent never change: create a new code instead. */
export interface UpdatePromoInput {
  active?: boolean
  maxRedemptions?: number | null
  perBuyerLimit?: number
  startsAt?: string | null
  expiresAt?: string | null
  note?: string
}

/* -------------------------------------------------------------------------- */
/* Two-way invite guests — /v1/admin/realtime-guests/list                      */
/* -------------------------------------------------------------------------- */

/**
 * Someone who joined a two-way call from an invite link and agreed to TH-Labs
 * emails. One row per email. Guests who did not agree are never listed.
 */
export interface RealtimeGuest {
  email: string
  /** The latest name they typed. */
  name: string
  /** How many calls they joined. */
  meetings: number
  firstJoinedAt: string
  lastJoinedAt: string
}

export interface RealtimeGuestList {
  items: RealtimeGuest[]
  total: number
}

/* GET /admin/progress: growth in totals, the only numbers a guest gets. */
export interface Progress {
  at: string
  users: { total: number; last30Days: number; previous30Days: number; weekly: Array<{ from: string; count: number }> }
  revenue: { currency: string; allTimeCents: number; payments: number; last30DaysCents: number; previous30DaysCents: number; monthly: Array<{ from: string; cents: number }> }
  companies: { active: number; people: number }
  dubbing: { last30Days: number; previous30Days: number; weekly: Array<{ from: string; count: number }> }
  live: { sessionsLast30Days: number; minutesLast30Days: number }
}

/* GET /admin/games: free online games for the break room. */
export interface Game {
  id: string
  title: string
  description: string
  howToPlay: string
  url: string
  thumb: string
  width: number
  height: number
}
