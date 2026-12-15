import { useEffect, useRef, useState } from 'react'

const ease = (t: number) => 1 - Math.pow(1 - t, 4)

/**
 * A number that rolls from its previous value to the new one. Light on
 * purpose (no animation library), so the panel's main bundle stays small.
 * The first value rolls up from zero; later changes roll from where it was
 * and flash softly so a change is noticed.
 */
export function CountUp({
  value,
  duration = 900,
  format = (n) => Math.round(n).toLocaleString(),
}: {
  value: number
  duration?: number
  format?: (n: number) => string
}) {
  const [shown, setShown] = useState(0)
  const [bump, setBump] = useState(0)
  const from = useRef(0)
  const first = useRef(true)

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    if (!first.current && start !== value) setBump((b) => b + 1)
    first.current = false
    if (reduce || start === value) {
      from.current = value
      setShown(value)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration)
      const v = start + (value - start) * ease(k)
      from.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return (
    <span className={`count-up${bump ? ' bumped' : ''}`} key={bump}>
      {format(shown)}
    </span>
  )
}
