import { afterEach, describe, expect, it, vi } from 'vitest'
import { endpoints, setAccessToken } from './api'

/**
 * POST /admin/billing/credit-packs takes no `whopPlanId` — only the PATCH
 * does — so a real-time pack is created, then attached. These pin that
 * sequence and what happens when the second step fails.
 */

type Call = { method: string; url: string; body: unknown }

function stub(patchStatus: number) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ method, url: String(input), body })
      const payload =
        method === 'POST'
          ? { pack: { id: 'pk_1', slug: 'realtime_10', whopPlanId: null }, warning: null }
          : patchStatus < 400
            ? { pack: { id: 'pk_1', slug: 'realtime_10', whopPlanId: 'plan_X1' }, warning: null }
            : { statusCode: patchStatus, message: 'Whop plan already used by realtime_30' }
      const status = method === 'POST' ? 201 : patchStatus
      return Promise.resolve({
        ok: status < 400,
        status,
        text: () => Promise.resolve(JSON.stringify(payload)),
      } as Response)
    }),
  )
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  setAccessToken(null)
})

const INPUT = {
  slug: 'realtime_10',
  credits: 600,
  priceCents: 299,
  wallet: 'REALTIME' as const,
  whopPlanId: 'plan_X1',
}

describe('createCreditPack with a Whop plan', () => {
  it('creates without whopPlanId, then attaches it with a PATCH', async () => {
    setAccessToken('tok')
    const calls = stub(200)

    const result = await endpoints.createCreditPack(INPUT)

    expect(calls.map((c) => c.method)).toEqual(['POST', 'PATCH'])
    expect(calls[0].body).not.toHaveProperty('whopPlanId')
    expect(calls[0].body).toMatchObject({ wallet: 'REALTIME', credits: 600 })
    expect(calls[1].url).toMatch(/\/admin\/billing\/credit-packs\/pk_1$/)
    expect(calls[1].body).toEqual({ whopPlanId: 'plan_X1' })
    expect(result.row?.whopPlanId).toBe('plan_X1')
    expect(result.warning).toBeNull()
  })

  it('keeps the created pack and warns when attaching fails', async () => {
    setAccessToken('tok')
    stub(409)

    const result = await endpoints.createCreditPack(INPUT)

    expect(result.row?.id).toBe('pk_1')
    expect(result.warning).toMatch(/was created, but attaching Whop plan plan_X1 failed/)
    expect(result.warning).toMatch(/already used by realtime_30/)
  })

  it('makes a single call for a token pack', async () => {
    setAccessToken('tok')
    const calls = stub(200)

    await endpoints.createCreditPack({ slug: 'pack_500', credits: 500, priceCents: 499, wallet: 'DUB' })

    expect(calls.map((c) => c.method)).toEqual(['POST'])
  })
})
