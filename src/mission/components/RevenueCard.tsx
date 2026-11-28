import { motion } from 'framer-motion'
import { GOALS } from '../config'
import { useCountUp } from '../hooks'
import { formatMoney } from '../snapshot'
import type { Snapshot } from '../types'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

export function RevenueCard({ s }: { s: Snapshot | null }) {
  const allTime = useCountUp(s?.revenueAllTime ?? null, { fromZero: true, duration: 2.4 })
  const whole = formatMoney(Math.floor(allTime / 100) * 100, s?.currency ?? 'usd')
  const cents = two(Math.floor(allTime) % 100)

  return (
    <section className="mc-card mc-revenue">
      <div className="mc-eyebrow">01 / Revenue, all time</div>
      <div className="mc-num mc-hero">
        {s?.revenueAllTime == null ? (
          '—'
        ) : (
          <>
            {whole}
            <span className="mc-hero-cents">.{cents}</span>
          </>
        )}
      </div>
      <div className="mc-hero-sub">
        {s ? (
          <>
            <span className="mc-positive">+{formatMoney(s.earnedToday, s.currency)}</span> today from{' '}
            {s.purchasesToday} {s.purchasesToday === 1 ? 'purchase' : 'purchases'}
          </>
        ) : (
          'Loading…'
        )}
      </div>

      <ActivityChart data={s?.activity24h ?? null} />

      <div className="mc-eyebrow mc-goals-head">02 / Mission goals</div>
      <div className="mc-goals">
        <GoalBar
          label="Revenue"
          value={s?.revenueAllTime ?? 0}
          target={GOALS.revenueCents}
          text={
            s?.revenueAllTime != null
              ? `${formatMoney(s.revenueAllTime, s.currency)} / ${formatMoney(GOALS.revenueCents, s.currency)}`
              : '—'
          }
        />
        <GoalBar
          label="B2B deals signed"
          value={GOALS.b2bDeals.signed}
          target={GOALS.b2bDeals.target}
          text={`${GOALS.b2bDeals.signed} / ${GOALS.b2bDeals.target}`}
        />
        <GoalBar
          label="Active users"
          value={s?.totalUsers ?? 0}
          target={GOALS.activeUsersTarget}
          text={
            s?.totalUsers != null
              ? `${s.totalUsers.toLocaleString('en-US')} / ${GOALS.activeUsersTarget.toLocaleString('en-US')}`
              : '—'
          }
        />
      </div>
    </section>
  )
}

const two = (n: number) => String(n).padStart(2, '0')

function GoalBar({ label, value, target, text }: { label: string; value: number; target: number; text: string }) {
  const k = Math.min(1, target ? value / target : 0)
  return (
    <div className="mc-goal">
      <div className="mc-goal-row">
        <span>{label}</span>
        <span className="mc-num">{text}</span>
      </div>
      <div className="mc-bar">
        <motion.span
          className="mc-bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: k }}
          transition={SPRING}
        />
      </div>
    </div>
  )
}

const CW = 524
const CH = 128

function ActivityChart({ data }: { data: number[] | null }) {
  const max = Math.max(1, ...(data ?? [1]))
  const pts = (data ?? []).map((v, i) => [(i / 23) * CW, CH - 8 - (v / max) * (CH - 24)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = pts.length ? `${line} L${CW},${CH} L0,${CH} Z` : ''
  const last = pts[pts.length - 1]

  return (
    <div className="mc-chart">
      <div className="mc-chart-head">
        <span>Activity, last 24 hours</span>
        {data && <span className="mc-num">{data.reduce((a, b) => a + b, 0).toLocaleString('en-US')} events</span>}
      </div>
      {data ? (
        <svg viewBox={`0 0 ${CW} ${CH}`} className="mc-chart-svg" aria-hidden="true">
          <defs>
            <linearGradient id="mc-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--mc-cream)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--mc-cream)" stopOpacity="0" />
            </linearGradient>
          </defs>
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
          {last && (
            <g transform={`translate(${last[0] - 2} ${last[1]})`}>
              <circle r="10" className="mc-ping-ring" />
              <circle r="4" fill="var(--mc-cream)" />
            </g>
          )}
        </svg>
      ) : (
        <div className="mc-chart-empty mc-muted">Waiting for the activity log…</div>
      )}
    </div>
  )
}
