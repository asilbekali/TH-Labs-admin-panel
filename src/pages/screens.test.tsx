import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { setAccessToken } from '../lib/api'

/**
 * Renders the real screens against a stubbed API that returns the documented
 * shapes, so a screen that throws on a field it did not expect fails here
 * rather than in front of an admin.
 *
 * The billing assertions are the point of the file: a missing Lemon Squeezy
 * API key means no purchase can ever be credited, and that has to be the
 * loudest thing on the page rather than a field in a table.
 */

const SUPERADMIN = {
  id: 1,
  email: 'super@th-labs.uz',
  name: 'Super Admin',
  role: 'SUPERADMIN',
  createdAt: '2026-01-01T00:00:00.000Z',
}

const OVERVIEW = {
  provider: 'lemonsqueezy',
  canGrantCredits: false,
  successUrl: 'https://th-labs.uz/plans/success',
  webhook: { required: false, note: 'No webhook is needed.' },
  plans: { total: 7, sellable: 6, unconfigured: ['PRO/MONTHLY'] },
  creditPacks: { total: 4, active: 4, unconfigured: ['pack_240'] },
  qualityCost: { fast: 5, balanced: 10, studio: 20 },
  tariff: { creditsPerMinute: 53, qualityMultiplier: { fast: 1 } },
}

const PLANS = [
  {
    id: 'plan_pro_monthly',
    tier: 'PRO',
    cycle: 'MONTHLY',
    priceCents: 1900,
    creditsGranted: 1200,
    grantDays: 30,
    grantsPerPeriod: 1,
    checkoutUrl: null,
    lsVariantId: null,
    active: true,
    configured: false,
    sellable: true,
    creditsPerPeriod: 1200,
  },
]

const PACKS = [
  {
    id: 'pack_1',
    slug: 'pack_240',
    credits: 240,
    priceCents: 500,
    currency: 'usd',
    popular: true,
    sortOrder: 1,
    checkoutUrl: 'https://th-labs.lemonsqueezy.com/checkout/buy/158094fd-d3ba-4dfd-8e9d-f9d713036ea4',
    lsVariantId: '2203420',
    wallet: 'DUB',
    active: true,
    configured: true,
  },
  {
    // A real-time pack: credits are SECONDS and Whop sells it. `configured`
    // is false on purpose — an API build that only checks the Lemon Squeezy
    // fields says so, and the panel must still call a Whop-attached pack sellable.
    id: 'pack_rt10',
    slug: 'realtime_10',
    credits: 600,
    priceCents: 299,
    currency: 'usd',
    popular: false,
    sortOrder: 1,
    checkoutUrl: null,
    lsVariantId: null,
    whopPlanId: 'plan_RtTen123',
    wallet: 'REALTIME',
    active: true,
    configured: false,
  },
]

const LOG_ROW = {
  id: 'log_1',
  createdAt: new Date().toISOString(),
  actorId: 1,
  actorEmail: 'super@th-labs.uz',
  actorRole: 'SUPERADMIN',
  action: 'user.role.change',
  method: 'PATCH',
  path: '/users/42',
  statusCode: 200,
  durationMs: 120,
  success: true,
  targetType: 'user',
  targetId: '42',
  targetLabel: 'ada@example.com',
  summary: 'Changed the role of ada@example.com',
  meta: { body: { role: 'ADMIN' } },
  ip: '10.0.0.1',
  userAgent: 'test-agent',
}

const FEEDBACK_NEW = {
  id: 7,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  subject: 'Uzbek dub drifts out of sync after ~3 minutes',
  message: 'The Uzbek voice starts fine but by minute three it is a second ahead of the lips.',
  kind: 'BUG',
  status: 'NEW',
  rating: 4,
  pagePath: '/studio',
  userId: 42,
  adminNote: null,
  userAgent: 'test-agent',
  createdAt: new Date().toISOString(),
}

const FEEDBACK_ANON = {
  id: 8,
  name: 'Someone',
  email: 'someone@example.com',
  subject: null,
  message: 'Please add Korean.',
  kind: 'FEATURE',
  status: 'RESOLVED',
  rating: null,
  pagePath: null,
  userId: null,
  adminNote: 'Shipped in 1.2.',
  userAgent: null,
  createdAt: '2026-09-02T00:00:00.000Z',
}

/**
 * The API's 404 envelope, as distinct from a static host's HTML 404 page. The
 * panel must reach opposite conclusions from the two — see the regression tests
 * at the bottom of this file.
 */
const API_404 = { statusCode: 404, message: 'Cannot GET /v1/admin/logs/actions' }

const NOW_ISO = new Date().toISOString()

const CITY = {
  now: NOW_ISO,
  from: NOW_ISO,
  people: [
    {
      visitorId: 'v_ada0000001',
      site: 'app',
      path: '/studio',
      doing: 'Dubbing intro.mp4 into Uzbek',
      since: NOW_ISO,
      lastSeen: NOW_ISO,
      user: { id: 42, name: 'Ada Lovelace', email: 'ada@example.com', role: 'USER' },
    },
    {
      visitorId: 'v_anon000001',
      site: 'landing',
      path: '/',
      doing: null,
      since: NOW_ISO,
      lastSeen: NOW_ISO,
      user: null,
    },
  ],
  today: {
    visitors: 128, appVisitors: 17, pageviews: 412, signups: 9, purchases: 3,
    subscriptions: 1, tokenPacks: 2, tokensSold: 2400, revenue: { usd: 3700 },
  },
  recentSignups: [{ id: 42, name: 'Ada Lovelace', email: 'ada@example.com', createdAt: NOW_ISO }],
  recentPurchases: [
    {
      id: 'pay_1', amountCents: 1900, currency: 'usd', description: 'Studio Max',
      kind: 'subscription', createdAt: NOW_ISO,
      user: { id: 42, name: 'Ada Lovelace', email: 'ada@example.com' },
    },
  ],
}

const HTML_404 =
  '<!DOCTYPE html><html lang="en"><body><h1>404</h1><p>This page could not be found.</p></body></html>'

function stubApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      const body = (() => {
        if (url.includes('/auth/refresh')) {
          return { ok: true, payload: { accessToken: 'tok', user: SUPERADMIN } }
        }
        if (url.includes('/admin/billing/overview')) return { ok: true, payload: OVERVIEW }
        if (url.includes('/admin/billing/plans')) return { ok: true, payload: { plans: PLANS } }
        if (url.includes('/admin/billing/credit-packs')) return { ok: true, payload: { packs: PACKS } }
        if (url.includes('/admin/logs/stream')) return { ok: false, payload: null }
        if (url.includes('/admin/city')) return { ok: true, payload: CITY }
        if (url.includes('/admin/logs/actions')) {
          return { ok: true, payload: ['user.role.change', 'billing.plan.update'] }
        }
        if (url.includes('/admin/logs/stats')) {
          return {
            ok: true,
            payload: {
              from: '', to: '', bucket: 'hour', total: 10, counted: 10, truncated: false,
              failed: 2, successRate: 0.8, avgDurationMs: 95,
              series: [{ at: new Date().toISOString(), total: 10, failed: 2 }],
              topActions: [], topActors: [],
            },
          }
        }
        if (url.includes('/admin/logs')) {
          return { ok: true, payload: { rows: [LOG_ROW], total: 1, page: 1, limit: 50 } }
        }
        if (url.includes('/users/all-users-data')) {
          return {
            ok: true,
            payload: [
              { ...SUPERADMIN, credits: 900 },
              {
                id: 42, email: 'ada@example.com', name: 'Ada', role: 'USER',
                credits: 60, freeDubUsed: false, createdAt: '2026-09-01T00:00:00.000Z',
              },
            ],
          }
        }
        if (url.includes('/feedback')) {
          // Honour the status filter, because the untriaged count is read off
          // `total` from exactly that query.
          const onlyNew = url.includes('status=NEW')
          const rows = onlyNew ? [FEEDBACK_NEW] : [FEEDBACK_NEW, FEEDBACK_ANON]
          return { ok: true, payload: { rows, total: rows.length, page: 1, limit: 25 } }
        }
        if (url.includes('/community')) {
          return {
            ok: true,
            payload: [{ id: 3, userName: 'Grace', email: 'grace@example.com', createdAt: '2026-09-10T00:00:00.000Z' }],
          }
        }
        if (url.includes('/health')) {
          return { ok: true, payload: { app: 'TH-LABS API', version: '1.0.0', mode: 'ok', ffmpeg: true, stages: [], database: 'up', pipeline: 'up' } }
        }
        return { ok: true, payload: [] }
      })()

      return Promise.resolve({
        ok: body.ok,
        status: body.ok ? 200 : 404,
        text: () => Promise.resolve(body.payload === null ? '' : JSON.stringify(body.payload)),
        json: () => Promise.resolve(body.payload),
      } as Response)
    }),
  )
}

beforeEach(() => {
  setAccessToken(null)
  stubApi()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function open(path: string) {
  window.history.pushState({}, '', path)
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // Wait out the boot-time refresh.
  await waitFor(() => expect(screen.queryByText(/Restoring session/i)).toBeNull())
}

describe('billing screen', () => {
  it('makes a missing Lemon Squeezy API key the loudest thing on the page', async () => {
    await open('/billing')

    await waitFor(() => {
      expect(screen.getByText(/AI-dubbing purchases cannot grant tokens/i)).toBeTruthy()
    })

    // It says what to do next, not just that something is wrong. Named in
    // both the banner and the status row, hence getAllByText.
    expect(screen.getAllByText(/LEMONSQUEEZY_API_KEY/).length).toBeGreaterThan(0)
    // And it is rendered with the critical treatment, not a generic warning.
    expect(document.querySelector('.alert.critical')).toBeTruthy()
  })

  it('shows the success URL and lists what cannot be bought', async () => {
    await open('/billing')

    await waitFor(() =>
      expect(screen.getAllByText('https://th-labs.uz/plans/success').length).toBeGreaterThan(0),
    )
    // The attached pack shows its variant id.
    await waitFor(() => expect(screen.getByText('2203420')).toBeTruthy())
    // Each unconfigured item is named in the status list, and packs again in
    // their own table.
    expect(screen.getAllByText(/PRO\/MONTHLY/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/pack_240/).length).toBeGreaterThan(0)
  })

  it('splits packs by wallet and shows Whop minute packs as on sale', async () => {
    await open('/billing')

    await waitFor(() =>
      expect(screen.getByText('Real-time dubbing · minute packs')).toBeTruthy(),
    )
    expect(screen.getByText('AI dubbing · token packs')).toBeTruthy()
    expect(screen.getByText('plan_RtTen123')).toBeTruthy()

    // Each slug lands in its own wallet's table.
    const rtRow = screen.getByText('realtime_10').closest('tr')!
    expect(within(rtRow).getByText('On sale')).toBeTruthy()
    const dubRow = screen.getByText('pack_240', { selector: '.mono' }).closest('tr')!
    expect(dubRow.closest('.section')!.textContent).toContain('token packs')

    // The health card reports Whop from the pack list.
    expect(screen.getByText('Real-time minutes are on sale through Whop')).toBeTruthy()
  })

  it('renders an unconfigured plan as unbuyable and opens its editor', async () => {
    await open('/billing')

    await waitFor(() => expect(screen.getByText('Cannot be bought')).toBeTruthy())

    fireEvent.click(screen.getByTitle('Edit plan'))

    // Lemon Squeezy needs both halves: the share link and the variant id.
    expect(screen.getByText('Lemon Squeezy checkout link')).toBeTruthy()
    expect(screen.getByText('Variant id')).toBeTruthy()

    // A non-LS link is caught before it reaches the API.
    fireEvent.change(screen.getByPlaceholderText(/lemonsqueezy\.com/), {
      target: { value: 'https://checkout.dodopayments.com/buy/pdt_1' },
    })
    expect(screen.getByText(/Must be a https:\/\/<store>\.lemonsqueezy\.com/)).toBeTruthy()
  })
})

describe('activity log', () => {
  it('renders rows as "who did what" and expands to the redacted meta', async () => {
    await open('/activity')

    await waitFor(() => {
      expect(screen.getByText(/Changed the role of ada@example.com/)).toBeTruthy()
    })
    expect(screen.getByText('super@th-labs.uz')).toBeTruthy()

    fireEvent.click(screen.getByText(/Changed the role of ada@example.com/))

    await waitFor(() => expect(screen.getByText(/secrets already redacted/i)).toBeTruthy())
    expect(screen.getByText(/"role": "ADMIN"/)).toBeTruthy()
  })
})

describe('users', () => {
  it('lists users with credits and offers a role change to a SUPERADMIN', async () => {
    await open('/users')

    await waitFor(() => expect(screen.getByText('ada@example.com')).toBeTruthy())

    fireEvent.click(screen.getAllByTitle(/Change role/)[1])

    await waitFor(() => expect(screen.getByText(/Change this user's role/i)).toBeTruthy())
  })
})

describe('community', () => {
  it('lists members joined from the landing page', async () => {
    await open('/community')

    await waitFor(() => expect(screen.getByText('grace@example.com')).toBeTruthy())
  })
})

describe('dashboard', () => {
  it('leads with billing health and shows recent activity', async () => {
    await open('/')

    await waitFor(() => {
      expect(screen.getByText(/AI-dubbing purchases cannot grant tokens/i)).toBeTruthy()
    })
    expect(screen.getByText(/Changed the role of ada@example.com/)).toBeTruthy()
  })
})

describe('mission control', () => {
  it('shows today in plain numbers, people in their buildings, and no emails', async () => {
    await open('/city')

    // Visitors today, and today's takings from the same /admin/city call.
    await waitFor(() => expect(screen.getByText('128')).toBeTruthy())
    expect(screen.getAllByText('$37').length).toBeGreaterThan(0)
    // The sidebar's own page names, shortened people, and what she is doing.
    expect(screen.getAllByText(/Studio/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Website · 1 visitor/)).toBeTruthy()
    expect(screen.getAllByText('Ada L.').length).toBeGreaterThan(0)
    expect(screen.getByText(/Dubbing intro\.mp4 into Uzbek/)).toBeTruthy()
    // A TV in an office is public.
    expect(document.body.textContent).not.toContain('ada@example.com')
  })
})

describe('feedback inbox', () => {
  it('lists messages and exposes the triage controls', async () => {
    await open('/feedback')

    await waitFor(() =>
      expect(screen.getByText(/Uzbek dub drifts out of sync/)).toBeTruthy(),
    )
    // The sender and how to reach them, plus the kind, which is what you triage on.
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
    expect(screen.getAllByText('BUG').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByText(/Uzbek dub drifts out of sync/))

    await waitFor(() => expect(screen.getByText(/Staff note/i)).toBeTruthy())
    // The message body itself, and a mailto so replying is one click.
    expect(screen.getByText(/by minute three it is a second ahead/)).toBeTruthy()
    expect(document.querySelector('a[href="mailto:ada@example.com"]')).toBeTruthy()
  })

  it('does not present an anonymous sender email as verified', async () => {
    await open('/feedback')

    await waitFor(() => expect(screen.getByText(/Please add Korean/)).toBeTruthy())
    fireEvent.click(screen.getByText(/Please add Korean/))

    // userId is null on that row, so the panel must say the address is
    // self-reported rather than implying the API vouched for it.
    await waitFor(() =>
      expect(screen.getByText(/name and email are self-reported/i)).toBeTruthy(),
    )
  })

  it('counts untriaged messages on the nav item so a new one gets noticed', async () => {
    await open('/')

    // One NEW row in the fixture, and the count has to come from the server's
    // own total for the NEW query — not from counting what is on screen.
    await waitFor(() => expect(document.querySelector('.nav-count')?.textContent).toBe('1'))

    const link = document.querySelector('.nav-count')?.closest('a')
    expect(link?.getAttribute('href')).toBe('/feedback')
  })
})

/* -------------------------------------------------------------------------- */
/* 404 is not one thing                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The regression these two tests guard.
 *
 * The panel used to treat every 404 as "this API build is missing the route",
 * which sent an operator off to redeploy a backend that was answering fine —
 * the real fault was that requests were landing on the marketing app, which
 * returns an HTML 404 for anything outside /v1. The two cases have to reach
 * opposite conclusions, so both directions are pinned.
 */
function stub404(payload: unknown, match: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/auth/refresh')) {
        const session = { accessToken: 'tok', user: SUPERADMIN }
        // refreshSession() reads json(), every other path reads text().
        return Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve(JSON.stringify(session)),
          json: () => Promise.resolve(session),
        } as Response)
      }

      if (url.includes(match)) {
        return Promise.resolve({
          ok: false,
          status: 404,
          text: () =>
            Promise.resolve(typeof payload === 'string' ? payload : JSON.stringify(payload)),
        } as Response)
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve('[]'),
      } as Response)
    }),
  )
}

describe('a 404 from the API and a 404 from something else', () => {
  it("blames the API build when the API's own 404 envelope comes back", async () => {
    stub404(API_404, '/admin/logs')
    await open('/activity')

    await waitFor(() =>
      expect(screen.getByText(/This API build has no activity log endpoints/i)).toBeTruthy(),
    )
    expect(screen.queryByText(/not talking to the API/i)).toBeNull()
  })

  it('blames the panel wiring when an HTML page comes back instead', async () => {
    stub404(HTML_404, '/admin/logs')
    await open('/activity')

    // The opposite conclusion, and it must name the fix — the route is fine,
    // the request never reached the API.
    await waitFor(() => expect(screen.getByText(/not talking to the API/i)).toBeTruthy())
    expect(screen.queryByText(/This API build has no activity log endpoints/i)).toBeNull()
    expect(screen.getAllByText(/th-labs\.uz\/v1/).length).toBeGreaterThan(0)
  })
})
