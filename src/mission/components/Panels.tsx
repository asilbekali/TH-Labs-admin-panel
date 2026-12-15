import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CreditCard, Mic, Sparkles, Video, Volume2 } from 'lucide-react'
import { TIMEZONE } from '../config'
import { useCountUp } from '../hooks'
import { formatMoney, initials, timeAgo } from '../snapshot'
import type { Feature, FeedItem, Snapshot, TermLine } from '../types'
import { Confetti, DeltaFloats } from './Fx'
import { useDeltas } from '../useDeltas'

const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

/* ------------------------------ feature use ------------------------------ */

const FEATURES: Record<Feature, string> = {
  video: 'Video dubbing',
  live: 'Real-time dubbing',
  tts: 'Text to speech',
}
const FEATURE_ICON = { video: Video, live: Mic, tts: Volume2 }

export function FeatureUse({ s }: { s: Snapshot | null }) {
  const uses = s?.featureUsesToday ?? { video: 0, live: 0, tts: 0 }
  const total = uses.video + uses.live + uses.tts
  const rows = (Object.keys(FEATURES) as Feature[]).sort((a, b) => uses[b] - uses[a])
  const top = Math.max(1, uses[rows[0]])

  return (
    <section className="mc-features">
      <div className="mc-section-head">
        <span className="mc-eyebrow">04 · Most used features today</span>
        <span className="mc-eyebrow">
          <span className="mc-num mc-features-total">{total.toLocaleString('en-US')}</span> times used
        </span>
      </div>
      {rows.map((f, i) => {
        const Icon = FEATURE_ICON[f]
        return (
        <motion.div key={f} layout transition={SPRING} className={`mc-feature${i === 0 && total ? ' top' : ''}`}>
          <span className="mc-feature-name">
            <Icon size={16} strokeWidth={2} />
            {FEATURES[f]}
          </span>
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
          <FeatureBump value={uses[f]} />
        </motion.div>
        )
      })}
    </section>
  )
}

/** A small "+1" over a feature row each time it is used. */
function FeatureBump({ value }: { value: number }) {
  const list = useDeltas(value)
  return <DeltaFloats list={list} format={(d) => String(d)} />
}

/* ------------------------------ live activity ---------------------------- */

const FEED_ICON = { joined: Sparkles, purchase: CreditCard, dubbed: Video }

export function ActivityFeed({ s, now }: { s: Snapshot | null; now: number }) {
  const online = s?.onlineUsers.length ?? 0
  return (
    <section className="mc-card mc-feed">
      <div className="mc-section-head">
        <span className="mc-eyebrow">05 · What's happening now</span>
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
      <Kpi label="Online right now" value={s?.peopleNow ?? null} sub={s ? `${s.websiteNow} on the website, the rest in the app` : ''} live />
      <Kpi label="Visitors today" value={s?.visitorsToday ?? null} sub="People who opened th-labs.uz" />
      <Kpi label="New sign-ups today" value={s?.newAccountsToday ?? null} sub="Brand-new accounts" />
      <Kpi
        label="Purchases today"
        value={s?.purchasesToday ?? null}
        sub={s ? `${s.creditsSoldToday.toLocaleString('en-US')} tokens sold` : ''}
      />
      <Kpi
        label="Earned today"
        value={s?.earnedToday ?? null}
        format={(v) => formatMoney(v, s?.currency ?? 'usd')}
        sub="Paid and confirmed today"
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
  live = false,
}: {
  label: string
  value: number | null
  sub: string
  format?: (v: number) => string
  money?: boolean
  live?: boolean
}) {
  const shown = useCountUp(value)
  const deltas = useDeltas(value)
  // Flash and lift whenever the number changes after the first value.
  const [flash, setFlash] = useState(0)
  const prev = useRef(value)
  useEffect(() => {
    if (prev.current != null && value != null && value !== prev.current) setFlash((f) => f + 1)
    prev.current = value
  }, [value])

  return (
    <div className={`mc-kpi${money ? ' money' : ''}${live ? ' live' : ''}`}>
      {flash > 0 && <span key={flash} className="mc-kpi-flash" />}
      <div className="mc-eyebrow">
        {live && <span className="mc-kpi-live" />}
        {label}
      </div>
      <div className="mc-num mc-kpi-value">
        {value == null ? '—' : format(shown)}
        <DeltaFloats list={deltas} format={(d) => format(d)} />
      </div>
      <div className="mc-muted">{sub}</div>
    </div>
  )
}

/* -------------------------------- terminal ------------------------------- */

const TERMINAL_ROWS = 4

/** The bottom strip: what the platform is doing, as it happens. Newest last. */
export function Terminal({ lines, online }: { lines: TermLine[]; online: boolean }) {
  const shown = lines.slice(-TERMINAL_ROWS)
  return (
    <footer className="mc-terminal" aria-label="Live actions">
      <div className="mc-terminal-head">
        <span className="mc-terminal-dots">
          <span />
          <span />
          <span />
        </span>
        <span>th-labs — live actions</span>
        <span className={`mc-terminal-state${online ? '' : ' off'}`}>{online ? 'streaming' : 'offline'}</span>
      </div>
      <ol className="mc-terminal-body">
        <AnimatePresence initial={false}>
          {shown.map((l, i) => (
            <motion.li
              key={l.id}
              layout
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className={`mc-term-line${l.ok ? '' : ' failed'}`}
            >
              <span className="mc-term-time">{termTime(l.at)}</span>
              <span className={`mc-term-tag tag-${l.tag.toLowerCase()}`}>{l.tag}</span>
              <span className="mc-term-who">{l.who}</span>
              <span className="mc-term-text">
                {l.text}
                {/* The cursor sits on the newest line, like a live tail. */}
                {i === shown.length - 1 && <span className="mc-term-cursor" />}
              </span>
              {l.meta ? <span className="mc-term-meta">{l.meta}</span> : <span />}
            </motion.li>
          ))}
        </AnimatePresence>
        {shown.length === 0 && (
          <li className="mc-term-line">
            <span className="mc-term-time" style={{ gridColumn: '1 / -1' }}>
              $ waiting for the first action
              <span className="mc-term-cursor" />
            </span>
          </li>
        )}
      </ol>
    </footer>
  )
}

const termTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { timeZone: TIMEZONE, hour12: false })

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
          <Confetti count={30} />
          <div className="mc-eyebrow">Someone just paid</div>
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
          <Confetti count={90} mode="rain" />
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
