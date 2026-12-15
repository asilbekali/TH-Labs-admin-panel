/**
 * Small visual effects shared by the Mission Control panels: rolling
 * odometer digits, "+N" floats when a number goes up, and confetti.
 */
import { useEffect, useState } from 'react'
import type { Delta } from '../useDeltas'

/* -------------------------------- odometer ------------------------------- */

const DIGITS = '0123456789'

/**
 * Renders `text` with every digit on its own rolling wheel. Wheels are keyed
 * from the right, so "$999" → "$1,000" rolls each wheel into place instead of
 * shifting them all. The first value rolls up from zeros.
 */
export function Odometer({ text, className = '' }: { text: string; className?: string }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)))
    return () => cancelAnimationFrame(r)
  }, [])

  const chars = [...text]
  return (
    <span className={`mc-odo ${className}`} aria-label={text}>
      {chars.map((ch, i) => {
        const fromRight = chars.length - i
        if (!DIGITS.includes(ch)) {
          return (
            <span key={`s${fromRight}`} className="mc-odo-sep" aria-hidden="true">
              {ch}
            </span>
          )
        }
        const d = ready ? Number(ch) : 0
        return (
          <span key={`d${fromRight}`} className="mc-odo-col" aria-hidden="true">
            <span
              className="mc-odo-strip"
              style={{ transform: `translateY(${-d * 10}%)`, transitionDelay: `${fromRight * 45}ms` }}
            >
              {DIGITS.split('').map((x) => (
                <span key={x}>{x}</span>
              ))}
            </span>
          </span>
        )
      })}
    </span>
  )
}

/* ---------------------------------- +N ----------------------------------- */

export function DeltaFloats({ list, format }: { list: Delta[]; format: (d: number) => string }) {
  return (
    <span className="mc-deltas" aria-hidden="true">
      {list.map((x) => (
        <span key={x.id} className="mc-delta">
          +{format(x.d)}
        </span>
      ))}
    </span>
  )
}

/* -------------------------------- confetti ------------------------------- */

const COLORS = ['var(--lime)', 'var(--peri)', 'var(--mint)', '#ffffff', 'var(--peri-soft)', 'var(--lime)']

/** A fixed pseudo-random sequence, so pieces do not reshuffle on re-render. */
const rand = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/**
 * `burst` throws pieces out from the centre (a purchase); `rain` drops them
 * from the top of the parent (a milestone).
 */
export function Confetti({ count = 28, mode = 'burst' }: { count?: number; mode?: 'burst' | 'rain' }) {
  return (
    <span className={`mc-confetti ${mode}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const a = rand(i + 1) * Math.PI * 2
        const dist = 120 + rand(i + 7) * 220
        const style =
          mode === 'burst'
            ? {
                '--x': `${Math.cos(a) * dist}px`,
                '--y': `${Math.sin(a) * dist * 0.7 - 40}px`,
                '--r': `${(rand(i + 3) - 0.5) * 720}deg`,
                '--c': COLORS[i % COLORS.length],
                animationDelay: `${rand(i + 5) * 120}ms`,
              }
            : {
                '--left': `${rand(i + 2) * 100}%`,
                '--drift': `${(rand(i + 4) - 0.5) * 200}px`,
                '--r': `${(rand(i + 3) - 0.5) * 1080}deg`,
                '--c': COLORS[i % COLORS.length],
                animationDelay: `${rand(i + 6) * 1400}ms`,
                animationDuration: `${2.6 + rand(i + 8) * 2}s`,
              }
        return <span key={i} className={`mc-piece${i % 3 === 0 ? ' round' : ''}`} style={style as React.CSSProperties} />
      })}
    </span>
  )
}
