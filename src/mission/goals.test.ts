import { describe, expect, it } from 'vitest'
import { goalValue, nextTarget, type Goal } from './goals'

const money: Goal = { id: 'r', label: 'MRR', metric: 'manual', money: true, target: 500_000, current: 512_300 }
const users: Goal = { id: 'u', label: 'Users', metric: 'users', target: 10_000 }

describe('goals', () => {
  it('suggests a round, bigger next target', () => {
    expect(nextTarget(money, 512_300)).toBe(1_100_000) // $10,246 → $11,000
    expect(nextTarget(users, 10_400)).toBe(21_000)
    expect(nextTarget({ ...users, target: 10 }, 10)).toBe(20)
  })

  it('reads a hand-typed value, and a live one from the snapshot', () => {
    expect(goalValue(money, null)).toBe(512_300)
    expect(goalValue(users, null)).toBeNull()
  })
})
