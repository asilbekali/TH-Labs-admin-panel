import { PartyPopper } from 'lucide-react'
import { BrandMark } from '../../components/Logo'
import { CHEER_STEP_CENTS, DEADLINE, TIMEZONE } from '../config'
import { formatMoney } from '../snapshot'
import type { Snapshot } from '../types'

const two = (n: number) => String(n).padStart(2, '0')

export function TopBar({
  now,
  offline,
  updatedAt,
  pollMs,
  s,
}: {
  now: number
  offline: boolean
  /** When the last snapshot arrived; drives the "updated Xs ago" ring. */
  updatedAt: number | null
  pollMs: number
  s: Snapshot | null
}) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  const date = new Date(now).toLocaleDateString('en-US', {
    timeZone: TIMEZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  const age = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null
  const deadlineLive = !!DEADLINE && Date.parse(DEADLINE.at) > now

  return (
    <header className="mc-top">
      <div className="mc-brand">
        <BrandMark />
        <span className="mc-wordmark">TH-Labs</span>
        <span className="mc-divider" />
        <span className="mc-title">Mission control</span>
        <span className="mc-brand-chip">Office screen</span>
      </div>

      <div className="mc-now">
        <span className={`mc-live${offline ? ' off' : ''}`} title="The screen refreshes itself every few seconds">
          <span className="mc-live-dot" />
          {offline ? 'Offline' : 'Live'}
          {!offline && age != null && (
            <span className="mc-live-age">{age < 2 ? 'just updated' : `updated ${age}s ago`}</span>
          )}
          {/* Fills up until the next refresh, then starts again. */}
          {!offline && updatedAt && (
            <span key={updatedAt} className="mc-live-bar" style={{ animationDuration: `${pollMs}ms` }} />
          )}
        </span>
        <div className="mc-clock">
          <div className="mc-num mc-clock-time">
            {parts.hour}
            <span className="mc-colon">:</span>
            {parts.minute}
            <span className="mc-clock-sec">{parts.second}</span>
          </div>
          <div className="mc-clock-date">{date} · Tashkent</div>
        </div>
      </div>

      {deadlineLive ? <Countdown now={now} /> : <NextCheer s={s} />}
    </header>
  )
}

/** How far today's takings are from the next spoken celebration. */
function NextCheer({ s }: { s: Snapshot | null }) {
  const earned = s?.earnedToday ?? 0
  const next = (Math.floor(earned / CHEER_STEP_CENTS) + 1) * CHEER_STEP_CENTS
  const k = (earned % CHEER_STEP_CENTS) / CHEER_STEP_CENTS
  const R = 30
  const C = 2 * Math.PI * R
  const currency = s?.currency ?? 'usd'

  return (
    <div className="mc-cheer">
      <div className="mc-cheer-text">
        <div className="mc-eyebrow">Next team celebration</div>
        <div className="mc-num mc-cheer-value">{formatMoney(next, currency)} today</div>
        <div className="mc-muted">
          {s ? (
            <>
              <span className="mc-ink">{formatMoney(next - earned, currency)}</span> to go ·{' '}
              {Math.floor(k * 100)}% there
            </>
          ) : (
            '—'
          )}
        </div>
      </div>
      <span className="mc-cheer-dial">
      <svg className="mc-cheer-ring" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r={R} className="mc-cheer-track" />
        <circle
          cx="38"
          cy="38"
          r={R}
          className="mc-cheer-fill"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - k)}
          transform="rotate(-90 38 38)"
        />
      </svg>
      <PartyPopper className="mc-cheer-icon" size={24} strokeWidth={1.8} />
      </span>
    </div>
  )
}

function Countdown({ now }: { now: number }) {
  const left = Date.parse(DEADLINE!.at) - now
  const s = Math.floor(left / 1000)
  const days = Math.floor(s / 86_400)
  const hms = `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
  return (
    <div className="mc-countdown">
      <div className="mc-eyebrow">{DEADLINE!.label}</div>
      <div className="mc-num mc-countdown-value">
        {days} <span className="mc-countdown-unit">{days === 1 ? 'day' : 'days'}</span> {hms}
      </div>
      <div className="mc-muted">{DEADLINE!.note}</div>
    </div>
  )
}
