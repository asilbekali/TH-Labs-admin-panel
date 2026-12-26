import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import { endpoints, streamLogs } from '../lib/api'
import type { LogRow } from '../lib/types'
import { createDemo } from './demo'
import { diff, startOfOfficeDay, toSnapshot } from './snapshot'
import type { CityPlus, LiveEvent, Snapshot } from './types'

const POLL_MS = 5_000
const SLOW_POLL_MS = 60_000
const LOGS_MAX = 300
const EVENTS_MAX = 40

export function useNow(everyMs = 1_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}

/**
 * Eases a number to its new value. `fromZero` rolls up from 0 on the first
 * value (the hero figure); otherwise the first value shows at once.
 */
export function useCountUp(target: number | null, { fromZero = false, duration = 1.6 } = {}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(fromZero || target == null ? 0 : target)
  const current = useRef<number | null>(fromZero ? 0 : target)

  useEffect(() => {
    if (target == null) return
    const start = current.current
    if (start == null || reduce) {
      current.current = target
      setShown(target)
      return
    }
    if (start === target) return
    const controls = animate(start, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        current.current = v
        setShown(v)
      },
    })
    return () => controls.stop()
  }, [target, duration, reduce])

  return shown
}

export interface Live {
  snapshot: Snapshot | null
  /** Newest last; each has a unique `key`. */
  events: Array<LiveEvent & { key: number }>
  error: Error | null
  demo: boolean
  /** When the last snapshot was built, for the "updated Xs ago" line. */
  updatedAt: number | null
}

/**
 * The one data source of the page. Real mode polls GET /admin/city every 5s,
 * user count and hourly activity every minute, and keeps the activity-log
 * stream open; demo mode steps the fake city every 5s. Both turn into a
 * Snapshot, and consecutive Snapshots are diffed into LiveEvents.
 */
export function useLiveSnapshot(demo: boolean, guest = false): Live {
  const [state, setState] = useState<Live>({ snapshot: null, events: [], error: null, demo, updatedAt: null })

  useEffect(() => {
    let alive = true
    let prev: Snapshot | null = null
    let key = 0
    const ctrl = new AbortController()
    const timers: Array<ReturnType<typeof setInterval>> = []
    let stopStream = () => {}

    let city: CityPlus | null = null
    let totalUsers: number | null = null
    let hourly: number[] | null = null
    let logs: LogRow[] = []

    const publish = (error: Error | null = null) => {
      if (!alive || !city) {
        if (alive && error) setState((s) => ({ ...s, error }))
        return
      }
      const at = Date.now()
      const next = toSnapshot(city, { totalUsers, hourly, logs, now: at })
      const happened = diff(prev, next)
      prev = next
      setState((s) => ({
        snapshot: next,
        events: [...s.events, ...happened.map((e) => ({ ...e, key: ++key }))].slice(-EVENTS_MAX),
        error,
        demo,
        updatedAt: at,
      }))
    }

    if (demo) {
      const fake = createDemo(startOfOfficeDay(Date.now()))
      const tick = () => {
        city = fake.city()
        logs = fake.logs()
        hourly = fake.hourly()
        publish()
      }
      tick()
      timers.push(
        setInterval(() => {
          fake.step()
          tick()
        }, POLL_MS),
      )
    } else {
      const pollCity = async () => {
        try {
          city = (await endpoints.city(startOfOfficeDay(Date.now()), ctrl.signal)) as CityPlus
          publish()
        } catch (e) {
          if (!ctrl.signal.aborted) publish(e instanceof Error ? e : new Error(String(e)))
        }
      }
      const pollSlow = async () => {
        const dayStart = startOfOfficeDay(Date.now())
        const [count, stats, today] = await Promise.allSettled([
          endpoints.usersCount(ctrl.signal),
          endpoints.logStats(
            { bucket: 'hour', from: new Date(Date.now() - 24 * 3_600_000).toISOString() },
            ctrl.signal,
          ),
          // Guests get the numbers, not the log.
          guest ? Promise.reject(new Error('guest')) : endpoints.logs({ from: dayStart, limit: 200 }, ctrl.signal),
        ])
        if (count.status === 'fulfilled') totalUsers = count.value.usersCount
        if (stats.status === 'fulfilled') hourly = stats.value.series.map((b) => b.total)
        if (today.status === 'fulfilled') {
          const ids = new Set(today.value.rows.map((r) => r.id))
          logs = [...logs.filter((r) => !ids.has(r.id)), ...today.value.rows]
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, LOGS_MAX)
        }
        publish()
      }
      void pollCity()
      void pollSlow()
      timers.push(setInterval(pollCity, POLL_MS), setInterval(pollSlow, SLOW_POLL_MS))
      // A bonus: without the stream, logs still refresh every minute.
      if (!guest) stopStream = streamLogs(
        (row) => {
          logs = [row, ...logs.filter((r) => r.id !== row.id)].slice(0, LOGS_MAX)
        },
        () => {},
      )
    }

    return () => {
      alive = false
      ctrl.abort()
      timers.forEach(clearInterval)
      stopStream()
    }
  }, [demo, guest])

  return state
}

/** Hides the on-screen buttons after `ms` without the mouse moving. */
export function useIdle(ms = 5_000) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    let t = setTimeout(() => setIdle(true), ms)
    const wake = () => {
      setIdle(false)
      clearTimeout(t)
      t = setTimeout(() => setIdle(true), ms)
    }
    window.addEventListener('mousemove', wake)
    window.addEventListener('keydown', wake)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousemove', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [ms])
  return idle
}
