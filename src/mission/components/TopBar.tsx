import { BrandMark } from '../../components/Logo'
import { DEADLINE, TIMEZONE } from '../config'

const two = (n: number) => String(n).padStart(2, '0')

export function TopBar({ now, offline }: { now: number; offline: boolean }) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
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

  return (
    <header className="mc-top">
      <div className="mc-brand">
        <BrandMark />
        <span className="mc-wordmark">TH-Labs</span>
        <span className="mc-divider" />
        <span className="mc-title">Mission control</span>
        <span className="mc-eyebrow">Team dashboard · Tashkent</span>
      </div>

      <div className="mc-now">
        <span className={`mc-live${offline ? ' off' : ''}`}>
          <span className="mc-live-dot" />
          {offline ? 'Offline' : 'Live'}
        </span>
        <div className="mc-clock">
          <div className="mc-num mc-clock-time">
            {parts.hour}
            <span className="mc-colon">:</span>
            {parts.minute}
          </div>
          <div className="mc-clock-date">{date}</div>
        </div>
      </div>

      <Countdown now={now} />
    </header>
  )
}

function Countdown({ now }: { now: number }) {
  const left = DEADLINE ? Date.parse(DEADLINE.at) - now : 0
  // Past (or no) deadline: an empty corner beats a clock stuck at zero.
  if (!DEADLINE || left <= 0) return <div />
  const s = Math.floor(left / 1000)
  const days = Math.floor(s / 86_400)
  const hms = `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
  return (
    <div className="mc-countdown">
      <div className="mc-eyebrow">{DEADLINE.label}</div>
      <div className="mc-num mc-countdown-value">
        {days} <span className="mc-countdown-unit">{days === 1 ? 'day' : 'days'}</span> {hms}
      </div>
      <div className="mc-muted">{DEADLINE.note}</div>
    </div>
  )
}
