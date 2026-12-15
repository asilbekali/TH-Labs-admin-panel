/**
 * The building blocks every redesigned screen shares, so the whole panel
 * reads like one control room: a hero header that says what the screen is for
 * and holds its main actions, and a strip of live numbers (KPI tiles) that
 * count up and, when given `onClick`, act as one-tap filters.
 */
import type { ReactNode } from 'react'
import { CountUp } from './CountUp'

export function PageHero({
  eyebrow,
  title,
  sub,
  actions,
  children,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  sub?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="hero">
      <div className="hero-text">
        {eyebrow && <div className="hero-eyebrow">{eyebrow}</div>}
        <h2 className="hero-title">{title}</h2>
        {sub && <div className="hero-sub">{sub}</div>}
      </div>
      {actions && <div className="hero-actions">{actions}</div>}
      {children}
    </header>
  )
}

export type KpiTone = 'plain' | 'ink' | 'lime' | 'peri' | 'mint' | 'danger'

export interface KpiProps {
  label: ReactNode
  value: number | string | null | undefined
  hint?: ReactNode
  tone?: KpiTone
  icon?: ReactNode
  format?: (n: number) => string
  /** Makes the tile a button, e.g. "show only these". */
  onClick?: () => void
  active?: boolean
}

export function Kpi({ label, value, hint, tone = 'plain', icon, format, onClick, active }: KpiProps) {
  const body = (
    <>
      <span className="kpi-top">
        {icon && <span className="kpi-icon">{icon}</span>}
        <span className="kpi-label">{label}</span>
      </span>
      <span className={`kpi-value${typeof value === 'string' ? ' text' : ''}`}>
        {value == null ? '—' : typeof value === 'number' ? <CountUp value={value} format={format} /> : value}
      </span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </>
  )
  const cls = `kpi ${tone}${onClick ? ' clickable' : ''}${active ? ' active' : ''}`
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-pressed={active}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="kpi-row">{children}</div>
}

/** A titled white card: the standard container for one job on a screen. */
export function Panel({
  title,
  meta,
  actions,
  children,
  pad = true,
  className = '',
}: {
  title?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  children: ReactNode
  pad?: boolean
  className?: string
}) {
  return (
    <section className={`panel ${className}`.trim()}>
      {(title || actions || meta) && (
        <div className="panel-head">
          {title && <h3>{title}</h3>}
          {meta && <span className="panel-meta">{meta}</span>}
          <span className="spacer" />
          {actions}
        </div>
      )}
      <div className={pad ? 'panel-body' : ''}>{children}</div>
    </section>
  )
}
