import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CreditCard, Sparkles, Video } from 'lucide-react'
import { TICKER } from '../config'
import { useCountUp } from '../hooks'
import { formatMoney, initials, timeAgo } from '../snapshot'
import type { Feature, FeedItem, Snapshot } from '../types'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

/* ------------------------------ feature use ------------------------------ */

const FEATURES: Record<Feature, string> = {
  video: 'Video dubbing',
  live: 'Real-time dubbing',
  tts: 'Text to speech',
}

export function FeatureUse({ s }: { s: Snapshot | null }) {
  const uses = s?.featureUsesToday ?? { video: 0, live: 0, tts: 0 }
  const total = uses.video + uses.live + uses.tts
  const rows = (Object.keys(FEATURES) as Feature[]).sort((a, b) => uses[b] - uses[a])
  const top = Math.max(1, uses[rows[0]])

  return (
    <section className="mc-features">
      <div className="mc-section-head">
        <span className="mc-eyebrow">04 / Feature use today</span>
        <span className="mc-eyebrow">
          <span className="mc-num mc-features-total">{total.toLocaleString('en-US')}</span> uses
        </span>
      </div>
      {rows.map((f, i) => (
        <motion.div key={f} layout transition={SPRING} className={`mc-feature${i === 0 && total ? ' top' : ''}`}>
          <span className="mc-feature-name">{FEATURES[f]}</span>
          <span className="mc-bar">
            <motion.span
              className="mc-bar-fill"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: uses[f] / top }}
              transition={SPRING}
            />
          </span>
          <span className="mc-num mc-feature-count">{uses[f].toLocaleString('en-US')}</span>
          <span className="mc-feature-share">{total ? Math.round((uses[f] / total) * 100) : 0}%</span>
        </motion.div>
      ))}
    </section>
  )
}

/* ------------------------------ live activity ---------------------------- */

const FEED_ICON = { joined: Sparkles, purchase: CreditCard, dubbed: Video }

export function ActivityFeed({ s, now }: { s: Snapshot | null; now: number }) {
  const online = s?.onlineUsers.length ?? 0
  return (
    <section className="mc-card mc-feed">
      <div className="mc-section-head">
        <span className="mc-eyebrow">05 / Live activity</span>
        <span className="mc-online">
          <span className="mc-online-dot" />
          {online} online now
        </span>
      </div>
      <ul className="mc-feed-list">
        <AnimatePresence initial={false}>
          {(s?.feed ?? []).map((f, i) => (
            <FeedRow key={f.id} f={f} now={now} newest={i === 0} currency={s!.currency} />
          ))}
        </AnimatePresence>
      </ul>
      {s && s.feed.length === 0 && <p className="mc-muted">Quiet so far today.</p>}
    </section>
  )
}

function FeedRow({ f, now, newest, currency }: { f: FeedItem; now: number; newest: boolean; currency: string }) {
  const Icon = FEED_ICON[f.kind]
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={SPRING}
      className={`mc-feed-row${newest ? ' newest' : ''}`}
    >
      <span className="mc-avatar">{initials(f.name)}</span>
      <div className="mc-feed-main">
        <div className="mc-feed-name">{f.name}</div>
        <div className="mc-feed-text">{f.text}</div>
        <div className="mc-feed-tag">
          <Icon size={12} strokeWidth={2} /> {f.tag} · {timeAgo(f.at, now)}
        </div>
      </div>
      {f.amount != null && <span className="mc-num mc-feed-amount">{formatMoney(f.amount, currency, true)}</span>}
    </motion.li>
  )
}

/* ---------------------------------- KPIs --------------------------------- */

export function KpiRow({ s }: { s: Snapshot | null }) {
  return (
    <section className="mc-kpis">
      <Kpi label="People here right now" value={s?.peopleNow ?? null} sub={s ? `${s.websiteNow} on the website` : ''} />
      <Kpi label="Visitors today" value={s?.visitorsToday ?? null} sub="On th-labs.uz" />
      <Kpi label="New accounts today" value={s?.newAccountsToday ?? null} sub="People who signed up" />
      <Kpi
        label="Purchases today"
        value={s?.purchasesToday ?? null}
        sub={s ? `${s.creditsSoldToday.toLocaleString('en-US')} credits sold` : ''}
      />
      <Kpi
        label="Earned today"
        value={s?.earnedToday ?? null}
        format={(v) => formatMoney(v, s?.currency ?? 'usd')}
        sub="From successful payments"
        money
      />
    </section>
  )
}

function Kpi({
  label,
  value,
  sub,
  format = (v) => Math.round(v).toLocaleString('en-US'),
  money = false,
}: {
  label: string
  value: number | null
  sub: string
  format?: (v: number) => string
  money?: boolean
}) {
  const shown = useCountUp(value)
  // Flash and lift whenever the number changes after the first value.
  const [flash, setFlash] = useState(0)
  const prev = useRef(value)
  useEffect(() => {
    if (prev.current != null && value != null && value !== prev.current) setFlash((f) => f + 1)
    prev.current = value
  }, [value])

  return (
    <div className={`mc-kpi${money ? ' money' : ''}`}>
      {flash > 0 && <span key={flash} className="mc-kpi-flash" />}
      <div className="mc-eyebrow">{label}</div>
      <div className="mc-num mc-kpi-value">{value == null ? '—' : format(shown)}</div>
      <div className="mc-muted">{sub}</div>
    </div>
  )
}

/* --------------------------------- ticker -------------------------------- */

export function Ticker() {
  const line = TICKER.join('   ·   ')
  return (
    <footer className="mc-ticker" aria-label={line}>
      <div className="mc-ticker-track">
        <span>{line}   ·   </span>
        <span aria-hidden="true">{line}   ·   </span>
      </div>
    </footer>
  )
}

/* -------------------------------- toasts --------------------------------- */

export interface PurchaseToastData {
  key: number
  name: string
  pack: string
  amount: number
  currency: string
}

export function PurchaseToast({ toast }: { toast: PurchaseToastData | null }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.key}
          className="mc-toast"
          initial={{ opacity: 0, y: -40, x: '-50%', scale: 0.9 }}
          animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
          exit={{ opacity: 0, y: -20, x: '-50%' }}
          transition={SPRING}
        >
          <span className="mc-burst" />
          <span className="mc-burst late" />
          <div className="mc-eyebrow">New purchase</div>
          <div className="mc-toast-name">{toast.name}</div>
          <div className="mc-muted">{toast.pack}</div>
          <div className="mc-num mc-toast-amount">{formatMoney(toast.amount, toast.currency, true)}</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function MilestoneToast({ amount }: { amount: string | null }) {
  return (
    <AnimatePresence>
      {amount && (
        <motion.div
          key={amount}
          className="mc-milestone"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        >
          <motion.div
            className="mc-milestone-card"
            initial={{ scale: 0.6 }}
            animate={{ scale: 1 }}
            transition={SPRING}
          >
            <span className="mc-burst big" />
            <span className="mc-burst big late" />
            <div className="mc-eyebrow">New money goal</div>
            <div className="mc-milestone-title">You made it, team</div>
            <div className="mc-num mc-milestone-amount">{amount}</div>
            <div className="mc-muted">earned today. Keep going.</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
