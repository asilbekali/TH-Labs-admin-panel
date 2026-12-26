import { describe, expect, it } from 'vitest'
import { dayLabel, toPlain, tried } from './plainLog'
import type { LogRow } from './types'

const row = (over: Partial<LogRow>): LogRow => ({
  id: Math.random().toString(), createdAt: '2026-12-26T10:00:00.000Z', actorId: 7, actorEmail: 'aziza@th-labs.uz', actorRole: 'ADMIN',
  action: 'billing.plan.update', method: 'PATCH', path: '/v1/x', statusCode: 200, durationMs: 5, success: true, targetType: null, targetId: null, targetLabel: null, summary: 'Updated the PRO plan', ...over,
})
const names = new Map([[7, 'Aziza Karimova']])

describe('the log in plain words', () => {
  it('uses the name and a normal sentence', () => {
    const [e] = toPlain([row({})], names)
    expect(`${e.who} ${e.did}`).toBe('Aziza Karimova updated the PRO plan')
  })
  it('joins the same thing done several times', () => {
    expect(toPlain([row({}), row({}), row({ summary: 'Updated the STUDIO plan' })], names).map((e) => e.times)).toEqual([2, 1])
  })
  it('explains a failure without codes', () => {
    const say = (over: Partial<LogRow>) => toPlain([row({ success: false, ...over })], names)[0].reason
    expect(say({ statusCode: 403 })).toBe('They are not allowed to do this.')
    expect(say({ statusCode: 409, meta: { error: { message: 'This code already exists', statusCode: 409 } } })).toBe('This code already exists.')
    expect(say({ statusCode: 500, meta: { error: 'PrismaClientKnownRequestError: x' } })).toContain('Our server had a problem')
  })
  it('says what someone tried to do', () => {
    for (const [did, want] of [['signed in', 'sign in'], ['updated the plan', 'update the plan'], ['dubbed a video', 'dub a video'], ['added a language', 'add a language'], ['sent an email', 'send an email'], ['cancelled their subscription', 'cancel their subscription'], ['uploaded a video', 'upload a video']]) expect(tried(did)).toBe(`tried to ${want}`)
    expect(tried('AI dubbing check')).toBe('tried this: AI dubbing check')
  })
  it('leaves out what the website does by itself', () => {
    expect(toPlain([row({ action: 'auth.refresh' }), row({ action: 'works.post' })], names)).toEqual([])
  })
  it('names the days', () => {
    const now = new Date('2026-12-26T12:00:00')
    expect(dayLabel(new Date('2026-12-26T01:00:00').toDateString(), now)).toBe('Today')
    expect(dayLabel(new Date('2026-12-25T23:00:00').toDateString(), now)).toBe('Yesterday')
  })
})
