import { describe, expect, it } from 'vitest'
import { canMarkPaid, formatMargin, secondsToTokens, signedTokens, tokensFrom } from './b2b'

describe('b2b units', () => {
  it('rounds seconds down to whole tokens, like the API', () => {
    expect(secondsToTokens(59)).toBe(9)
    expect(secondsToTokens(60)).toBe(10)
    expect(secondsToTokens(0)).toBe(0)
  })

  it('prefers the converted …Tokens key', () => {
    expect(tokensFrom({ poolTokens: 100, poolSeconds: 999 }, 'poolTokens', 'poolSeconds')).toBe(100)
  })

  it('converts a key the staff interceptor leaves in seconds (secondsLeft)', () => {
    expect(tokensFrom({ secondsLeft: 3600 }, 'tokensLeft', 'secondsLeft')).toBe(600)
  })

  it('answers null when neither key is present', () => {
    expect(tokensFrom({}, 'a', 'b')).toBeNull()
    expect(tokensFrom(null, 'a', 'b')).toBeNull()
  })

  it('formats margin and signed tokens', () => {
    expect(formatMargin(0.83)).toBe('83%')
    expect(signedTokens(-300)).toBe('−300 tokens')
    expect(signedTokens(1200)).toBe('+1,200 tokens')
  })

  it('only offers mark-paid on open or expired bank transfers', () => {
    expect(canMarkPaid({ method: 'BANK_TRANSFER', status: 'AWAITING_PAYMENT' })).toBe(true)
    expect(canMarkPaid({ method: 'BANK_TRANSFER', status: 'EXPIRED' })).toBe(true)
    expect(canMarkPaid({ method: 'BANK_TRANSFER', status: 'PAID' })).toBe(false)
    expect(canMarkPaid({ method: 'CARD', status: 'AWAITING_PAYMENT' })).toBe(false)
  })
})

import { generatePassword } from './b2b'

describe('generatePassword', () => {
  it('is 14 chars, has one symbol and no look-alikes', () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword()
      expect(pw).toHaveLength(14)
      expect(pw.replace(/[^!@#$%*?]/g, '')).toHaveLength(1)
      expect(pw).not.toMatch(/[0O1lI]/)
    }
  })
})
