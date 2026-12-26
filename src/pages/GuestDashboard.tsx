import { Building2, CreditCard, Clapperboard, Eye, Globe, Radio, TrendingUp, Users as UsersIcon, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { endpoints, isMissingRoute } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { formatCents, formatNumber } from '../lib/format'
import { Board, type Slot, type Widget } from '../board/Board'
import { CountUp } from '../components/CountUp'
import { ErrorState } from '../components/ui'

/**
 * What a guest (a shareholder, a teacher) sees: how TH-Labs is growing, as
 * totals. No names, no emails, nothing to press but Mission control.
 */
export function GuestDashboard() {
  const progress = useQuery((signal) => endpoints.progress(signal))
  const d = progress.data
  if (progress.error) return isMissingRoute(progress.error) ? <p className="page-intro">The numbers appear here after the next server update.</p> : <ErrorState error={progress.error} onRetry={progress.refetch} />
  if (!d) return <div className="skeleton" style={{ height: 420, borderRadius: 24 }} />

  const stat = (id: string, title: string, icon: LucideIcon, value: number, sub: string, opt: { money?: boolean; dark?: boolean } = {}): Widget => ({
    id, title, icon, w: 3, h: 2, minW: 2, minH: 2,
    render: () => <Stat title={title} icon={icon} value={value} sub={sub} {...opt} />,
  })
  const widgets: Widget[] = [
    {
      id: 'hello', title: 'TH-Labs progress', icon: Eye, w: 6, h: 4, minW: 4, minH: 4,
      render: () => (
        <section className="w" aria-label="TH-Labs progress">
          <div className="w-chips"><span className="w-chip on">Live numbers</span><span className="w-chip"><Eye aria-hidden /> View only</span></div>
          <h2 className="w-big">TH-Labs <span>{formatNumber(d.users.total)} people use it</span></h2>
          <p className="w-stat-sub" style={{ marginTop: 'auto' }}>{change(d.users.last30Days, d.users.previous30Days, 'new people')}</p>
          <div className="w-actions"><Link to="/city" className="w-btn on"><Globe aria-hidden />Mission control</Link></div>
        </section>
      ),
    },
    stat('users', 'New users', UsersIcon, d.users.last30Days, 'in the last 30 days'),
    stat('companies', 'Companies', Building2, d.companies.active, `${formatNumber(d.companies.people)} people work in them`),
    stat('revenue', 'Revenue', CreditCard, d.revenue.last30DaysCents, `${formatCents(d.revenue.allTimeCents)} in total`, { money: true, dark: true }),
    stat('dubs', 'Videos dubbed', Clapperboard, d.dubbing.last30Days, change(d.dubbing.last30Days, d.dubbing.previous30Days)),
    { id: 'growth', title: 'New users each week', icon: TrendingUp, w: 7, h: 6, minW: 4, minH: 4, render: () => <Bars title="New users each week" icon={TrendingUp} rows={d.users.weekly.map((x) => ({ at: x.from, value: x.count }))} label={week} /> },
    { id: 'money', title: 'Revenue each month', icon: CreditCard, w: 5, h: 6, minW: 3, minH: 4, render: () => <Bars title="Revenue each month" icon={CreditCard} rows={d.revenue.monthly.map((x) => ({ at: x.from, value: x.cents }))} label={month} format={formatCents} /> },
    { id: 'video', title: 'Videos dubbed each week', icon: Clapperboard, w: 7, h: 5, minW: 4, minH: 4, render: () => <Bars title="Videos dubbed each week" icon={Clapperboard} rows={d.dubbing.weekly.map((x) => ({ at: x.from, value: x.count }))} label={week} /> },
    { id: 'live', title: 'Live dubbing, 30 days', icon: Radio, w: 5, h: 5, minW: 3, minH: 2, render: () => <Stat title="Live dubbing, 30 days" icon={Radio} value={d.live.minutesLast30Days} sub={`minutes, in ${formatNumber(d.live.sessionsLast30Days)} ${d.live.sessionsLast30Days === 1 ? 'session' : 'sessions'}`} /> },
  ]
  return <div className="dash"><Board boardKey="guest" widgets={widgets} defaults={SLOTS} /></div>
}

const SLOTS: Record<string, Slot> = {
  hello: { x: 0, y: 0, w: 6, h: 4 },
  users: { x: 6, y: 0, w: 3, h: 2 },
  companies: { x: 9, y: 0, w: 3, h: 2 },
  dubs: { x: 6, y: 2, w: 3, h: 2 },
  revenue: { x: 9, y: 2, w: 3, h: 2 },
  growth: { x: 0, y: 4, w: 7, h: 6 },
  money: { x: 7, y: 4, w: 5, h: 6 },
  video: { x: 0, y: 10, w: 7, h: 5 },
  live: { x: 7, y: 10, w: 5, h: 5 },
}

const week = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const month = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { month: 'short' })

/** "12 new people in the last 30 days, 4 more than the 30 days before". */
function change(now: number, before: number, what?: string) {
  const diff = now - before
  const than = diff === 0 ? 'the same as the 30 days before' : `${formatNumber(Math.abs(diff))} ${diff > 0 ? 'more' : 'fewer'} than the 30 days before`
  return what ? `${formatNumber(now)} ${what} in the last 30 days, ${than}` : than
}

function Stat({ title, icon: Icon, value, sub, money, dark }: { title: string; icon: LucideIcon; value: number; sub: string; money?: boolean; dark?: boolean }) {
  return (
    <section className={`w${dark ? ' ink' : ''}`} aria-label={title}>
      <div className="w-stat-top"><h2>{title}</h2><span className="w-icon"><Icon aria-hidden /></span></div>
      <div className="w-stat-value">{money ? <CountUp value={value} format={formatCents} /> : <CountUp value={value} />}</div>
      <p className="w-stat-sub">{sub}</p>
    </section>
  )
}

function Bars({ title, icon: Icon, rows, label, format = formatNumber }: { title: string; icon: LucideIcon; rows: { at: string; value: number }[]; label: (iso: string) => string; format?: (n: number) => string }) {
  const top = Math.max(...rows.map((r) => r.value), 1)
  return (
    <section className="w" aria-label={title}>
      <header className="w-head"><span className="w-icon"><Icon aria-hidden /></span><h2>{title}</h2></header>
      <ol className="gbars">
        {rows.map((r, i) => (
          <li key={r.at} title={`${label(r.at)}: ${format(r.value)}`}>
            <b className={r.value === top || i === rows.length - 1 ? 'show' : ''}>{format(r.value)}</b>
            <i className={i === rows.length - 1 ? 'now' : ''} style={{ height: `${Math.max(3, (r.value / top) * 100)}%` }} />
            <span className={(rows.length - 1 - i) % (rows.length > 8 ? 3 : 1) === 0 ? '' : 'hide'}>{label(r.at)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
