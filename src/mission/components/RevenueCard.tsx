import { useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Check, Pencil } from 'lucide-react'
import { TIMEZONE } from '../config'
import { goalValue, isMoney, nextTarget, useGoals, type Goal } from '../goals'
import { formatMoney } from '../snapshot'
import type { Snapshot } from '../types'
import { DeltaFloats, Odometer } from './Fx'
import { useDeltas } from '../useDeltas'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

export function RevenueCard({
  s,
  onEditGoals,
}: {
  s: Snapshot | null
  /** Opens the goal editor; with a goal, to move it on to its next target. */
  /** Left out for guests, who only look. */
  onEditGoals?: (next?: { id: string; target: number }) => void
}) {
  const goals = useGoals()
  const total = s?.revenueAllTime ?? null
  const currency = s?.currency ?? 'usd'
  const deltas = useDeltas(total)
  const whole = total == null ? '' : formatMoney(Math.floor(total / 100) * 100, currency)
  const cents = total == null ? '' : two(Math.floor(total) % 100)

  return (
    <section className="mc-card mc-revenue">
      <div className="mc-eyebrow">
        01 · Money earned <span className="mc-eyebrow-soft">since day one</span>
      </div>
      <div className={`mc-num mc-hero${deltas.length ? ' rising' : ''}`}>
        {total == null ? (
          '—'
        ) : (
          <>
            <Odometer text={whole} />
            <span className="mc-hero-cents">
              .<Odometer text={cents} />
            </span>
          </>
        )}
        <DeltaFloats list={deltas} format={(d) => formatMoney(d, currency, true)} />
      </div>
      <div className="mc-hero-sub">
        {s ? (
          <>
            <span className="mc-positive mc-today-pill">+{formatMoney(s.earnedToday, s.currency)} today</span>
            from {s.purchasesToday} {s.purchasesToday === 1 ? 'purchase' : 'purchases'}
          </>
        ) : (
          'Loading…'
        )}
      </div>

      <ActivityChart data={s?.activity24h ?? null} />

      <div className="mc-goals-head">
        <span className="mc-eyebrow">02 · Our goals</span>
        {onEditGoals && (
          <button type="button" className="mc-goals-edit" onClick={() => onEditGoals()}>
            <Pencil size={14} strokeWidth={2} /> Edit goals
          </button>
        )}
      </div>
      <div className="mc-goals">
        {goals.map((g) => (
          <GoalBar key={g.id} goal={g} s={s} currency={currency} onNext={onEditGoals} />
        ))}
        {goals.length === 0 && onEditGoals && (
          <button type="button" className="mc-goals-empty" onClick={() => onEditGoals()}>
            No goals yet. Set the team's first goal →
          </button>
        )}
      </div>
    </section>
  )
}

const two = (n: number) => String(n).padStart(2, '0')

function GoalBar({
  goal,
  s,
  currency,
  onNext,
}: {
  goal: Goal
  s: Snapshot | null
  currency: string
  onNext?: (next: { id: string; target: number }) => void
}) {
  const value = goalValue(goal, s)
  const fmt = (n: number) => (isMoney(goal) ? formatMoney(n, currency) : Math.round(n).toLocaleString('en-US'))
  const k = Math.min(1, goal.target && value != null ? value / goal.target : 0)
  const done = k >= 1
  return (
    <div className={`mc-goal${done ? ' done' : ''}`}>
      <div className="mc-goal-row">
        <span className="mc-goal-label">
          {done && <Check size={16} strokeWidth={2.6} />}
          {goal.label}
        </span>
        <span className="mc-goal-right">
          <span className="mc-num">{value == null ? '—' : `${fmt(value)} of ${fmt(goal.target)}`}</span>
          {done && onNext ? (
            // Reached: celebrate, and offer the next, bigger goal in one tap.
            <button
              type="button"
              className="mc-goal-next"
              onClick={() => onNext({ id: goal.id, target: nextTarget(goal, value) })}
            >
              Set the next goal <ArrowRight size={14} strokeWidth={2.2} />
            </button>
          ) : (
            <span className="mc-goal-pct">{Math.floor(k * 100)}%</span>
          )}
        </span>
      </div>
      <div className="mc-bar">
        <motion.span
          className="mc-bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: k }}
          transition={SPRING}
        />
        {/* The tip of the bar, a glowing bead that marks "we are here". */}
        <motion.span
          className="mc-bar-bead"
          initial={{ left: '0%' }}
          animate={{ left: `${k * 100}%` }}
          transition={SPRING}
        />
      </div>
    </div>
  )
}

const CW = 524
const CH = 118

const hourLabel = (hoursAgo: number) =>
  new Date(Date.now() - hoursAgo * 3_600_000).toLocaleTimeString('en-GB', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }) + ':00'

function ActivityChart({ data }: { data: number[] | null }) {
  const [hover, setHover] = useState<number | null>(null)
  const n = data?.length ?? 0
  const max = Math.max(1, ...(data ?? [1]))
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * CW : 0)
  const y = (v: number) => CH - 6 - (v / max) * (CH - 26)
  const pts = (data ?? []).map((v, i) => [x(i), y(v)] as const)
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ')
  const area = pts.length ? `${line} L${CW},${CH} L0,${CH} Z` : ''
  const last = pts[pts.length - 1]
  const peak = data ? data.indexOf(Math.max(...data)) : -1
  const focus = hover ?? null

  return (
    <div className="mc-chart">
      <div className="mc-chart-head">
        <span>How busy the platform was · last 24 hours</span>
        {data && <span className="mc-num">{data.reduce((a, b) => a + b, 0).toLocaleString('en-US')} actions</span>}
      </div>
      {data ? (
        <>
          <svg
            viewBox={`0 0 ${CW} ${CH}`}
            className="mc-chart-svg"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setHover(Math.round(((e.clientX - r.left) / r.width) * (n - 1)))
            }}
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id="mc-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--mc-cream)" stopOpacity="0.28" />
                <stop offset="1" stopColor="var(--mc-cream)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line key={g} x1="0" x2={CW} y1={CH * g} y2={CH * g} className="mc-chart-grid" />
            ))}
            <motion.path
              d={area}
              fill="url(#mc-area)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.2, delay: 0.8 }}
            />
            <motion.path
              d={line}
              fill="none"
              stroke="var(--mc-cream)"
              strokeWidth="2"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.8, ease: 'easeInOut' }}
            />
            {peak >= 0 && focus == null && (
              <g transform={`translate(${pts[peak][0]} ${pts[peak][1]})`}>
              <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.9 }}>
                <circle r="3.5" className="mc-chart-peak" />
                <text
                  y="-10"
                  textAnchor={peak < 4 ? 'start' : peak > n - 5 ? 'end' : 'middle'}
                  className="mc-chart-label"
                >
                  Busiest · {hourLabel(n - 1 - peak)}
                </text>
              </motion.g>
              </g>
            )}
            {last && focus == null && (
              <g transform={`translate(${last[0] - 2} ${last[1]})`}>
                <circle r="10" className="mc-ping-ring" />
                <circle r="4" fill="var(--mc-cream)" />
              </g>
            )}
            {focus != null && pts[focus] && (
              <g>
                <line x1={pts[focus][0]} x2={pts[focus][0]} y1="0" y2={CH} className="mc-chart-scrub" />
                <circle cx={pts[focus][0]} cy={pts[focus][1]} r="5" fill="var(--mc-cream)" />
                <text
                  x={pts[focus][0]}
                  y="12"
                  textAnchor={focus < 5 ? 'start' : focus > n - 6 ? 'end' : 'middle'}
                  className="mc-chart-label strong"
                >
                  {hourLabel(n - 1 - focus)} · {data[focus].toLocaleString('en-US')} actions
                </text>
              </g>
            )}
          </svg>
          <div className="mc-chart-axis">
            <span>24 h ago</span>
            <span>12 h ago</span>
            <span>Now</span>
          </div>
        </>
      ) : (
        <div className="mc-chart-empty mc-muted">Waiting for the activity log…</div>
      )}
    </div>
  )
}

