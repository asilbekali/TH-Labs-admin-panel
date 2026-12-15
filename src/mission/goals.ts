/**
 * The team's goals on Mission control, which admins set themselves.
 *
 * A goal follows one live number (money earned, users, purchases today…) or a
 * number typed in by hand for things the database does not know yet, like MRR
 * or B2B deals signed. When a goal is reached the screen offers the next one.
 *
 * Saved in this browser (localStorage) and shared live between its tabs, so
 * the TV and the laptop that edits it stay in step when they are the same
 * browser profile. A team-wide store needs an API endpoint; see
 * docs/backend-mission-control-prompt.md ("Goals").
 */
import { useSyncExternalStore } from 'react'
import { GOALS } from './config'
import type { Snapshot } from './types'

export type GoalMetric = 'revenueAllTime' | 'earnedToday' | 'purchasesToday' | 'newAccountsToday' | 'users' | 'manual'

export interface Goal {
  id: string
  label: string
  metric: GoalMetric
  /** Cents for money metrics, a count otherwise. */
  target: number
  /** Only for `manual`: the current value, typed in. */
  current?: number
  /** Only for `manual`: is it money (cents) or a count? */
  money?: boolean
}

export const METRICS: Record<GoalMetric, { label: string; money: boolean; hint: string }> = {
  revenueAllTime: { label: 'Money earned, all time', money: true, hint: 'Follows the big number, live' },
  earnedToday: { label: 'Money earned today', money: true, hint: 'Starts again at midnight, Tashkent' },
  purchasesToday: { label: 'Purchases today', money: false, hint: 'Starts again at midnight' },
  newAccountsToday: { label: 'New sign-ups today', money: false, hint: 'Starts again at midnight' },
  users: { label: 'Users, total', money: false, hint: 'Every account ever created' },
  manual: { label: 'Typed in by hand', money: false, hint: 'For MRR, B2B deals, anything else' },
}

export const MAX_GOALS = 3
const KEY = 'th-mission-goals'

export const DEFAULT_GOALS: Goal[] = [
  { id: 'revenue', label: 'Revenue', metric: 'revenueAllTime', target: GOALS.revenueCents },
  { id: 'b2b', label: 'B2B deals signed', metric: 'manual', target: GOALS.b2bDeals.target, current: GOALS.b2bDeals.signed },
  { id: 'users', label: 'Users', metric: 'users', target: GOALS.activeUsersTarget },
]

const listeners = new Set<() => void>()
let cache: Goal[] | null = null

function read(): Goal[] {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as Goal[]) : null
    cache = Array.isArray(parsed) && parsed.length ? parsed.slice(0, MAX_GOALS) : DEFAULT_GOALS
  } catch {
    cache = DEFAULT_GOALS
  }
  return cache
}

export function saveGoals(goals: Goal[]) {
  cache = goals.slice(0, MAX_GOALS)
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* blocked storage: the goals still apply until the page reloads */
  }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  // Another tab (the TV) changed them.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    cache = null
    cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function useGoals(): Goal[] {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_GOALS)
}

export const isMoney = (g: Goal) => (g.metric === 'manual' ? !!g.money : METRICS[g.metric].money)

/** Where the goal stands now; null when the API does not report it yet. */
export function goalValue(g: Goal, s: Snapshot | null): number | null {
  switch (g.metric) {
    case 'manual':
      return g.current ?? 0
    case 'revenueAllTime':
      return s?.revenueAllTime ?? null
    case 'earnedToday':
      return s?.earnedToday ?? null
    case 'purchasesToday':
      return s?.purchasesToday ?? null
    case 'newAccountsToday':
      return s?.newAccountsToday ?? null
    case 'users':
      return s?.totalUsers ?? null
  }
}

/**
 * A round next target once a goal is reached: double it, rounded to a
 * friendly number ($5,000 → $10,000; 10,000 users → 20,000).
 */
export function nextTarget(g: Goal, value: number | null): number {
  const base = Math.max(g.target, value ?? 0) * 2
  const unit = isMoney(g) ? 100 : 1
  const whole = base / unit
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, whole))) - 1)
  return Math.ceil(whole / step) * step * unit
}

export const newGoalId = () => `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
