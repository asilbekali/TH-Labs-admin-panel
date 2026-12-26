import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Activity, ArrowRight, BarChart3, Building2, CalendarDays, Coins, CreditCard, Gift, Globe, Mail, MessageSquare, Search, ShieldCheck, Tag, Ticket, TrendingUp, TriangleAlert, UserPlus, Users as UsersIcon, Zap, type LucideIcon } from 'lucide-react'
import { API_BASE, ApiError, endpoints, isMissingRoute, isWrongApiBase } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { useFeedbackInbox } from '../lib/feedbackInbox'
import { formatCents, formatNumber, isWithinDays, relativeTime } from '../lib/format'
import { useActionsSlot } from '../lib/topbar'
import { isBackground, peopleLog, whoOf } from '../lib/plainLog'
import type { LogRow } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { Board, BoardActions, useRows, type Slot, type Widget } from '../board/Board'
import { BillingStatus } from '../components/BillingStatus'
import { CountUp } from '../components/CountUp'
import { BarChart, ErrorState, InfoNote, WrongApiBaseNote } from '../components/ui'

/** The stats window the dashboard chart covers. */
const WINDOW_HOURS = 24

export function Dashboard() {
  const { user } = useAuth()
  const slot = useActionsSlot()

  const overview = useQuery((signal) => endpoints.billingOverview(signal))
  const users = useQuery((signal) => endpoints.users(signal))
  const community = useQuery((signal) => endpoints.community(signal))

  // Pinned once per mount: recomputing this on every render would give the
  // query a new key each time and refetch the chart in a loop.
  const [from] = useState(() => new Date(Date.now() - WINDOW_HOURS * 3_600_000).toISOString())
  const stats = useQuery((signal) => endpoints.logStats({ bucket: 'hour', from }, signal), [from])
  const recent = useQuery((signal) => peopleLog({ limit: 40 }, signal))

  // Newest first is the API's own order for the inbox, so an unfiltered first
  // page is already "the latest five".
  const feedback = useQuery((signal) => endpoints.feedback({ limit: 10 }, signal))
  const untriaged = useFeedbackInbox()
  const companies = useQuery((signal) => endpoints.b2bOverview(signal))

  const userRows = users.data ?? []
  const names = new Map(userRows.filter((u) => u.name).map((u) => [Number(u.id), String(u.name)]))
  const newThisWeek = userRows.filter((u) => isWithinDays(u.createdAt, 7)).length

  // The first error that proves the panel is not reaching the API at all. Every
  // query on this page fails the same way when that happens, so one is enough.
  const misrouted = [overview.error, users.error, stats.error, recent.error, feedback.error].find(
    isWrongApiBase,
  )

  const health = useQuery((signal) => endpoints.health(signal))

  const failRate = stats.data ? 1 - (stats.data.successRate ?? 1) : null
  const systems: Array<{
    name: string
    detail: string
    state: 'ok' | 'warn' | 'bad' | 'idle'
    to: string
  }> = [
    {
      name: 'API',
      detail: health.error
        ? 'Not answering'
        : health.data
          ? `Mode ${health.data.mode}${health.data.version ? ` · v${health.data.version}` : ''}`
          : 'Checking…',
      state: health.error ? 'bad' : !health.data ? 'idle' : health.data.mode === 'ok' ? 'ok' : 'warn',
      to: '/activity',
    },
    {
      name: 'Database and dubbing pipeline',
      detail: health.data ? `Database ${health.data.database} · pipeline ${health.data.pipeline}` : 'Checking…',
      state: !health.data
        ? 'idle'
        : health.data.database === 'up' && (health.data.pipeline === 'up' || health.data.pipeline === 'ok')
          ? 'ok'
          : health.data.database === 'up'
            ? 'warn'
            : 'bad',
      to: '/activity',
    },
    {
      name: 'Card payments',
      detail:
        overview.data?.octo?.configured === false
          ? 'Not set up on the server'
          : overview.data?.octo?.testMode
            ? 'Test mode: nobody is charged'
            : 'Working',
      state: overview.error
        ? 'idle'
        : overview.data?.octo?.configured === false
          ? 'bad'
          : overview.data?.octo?.testMode
            ? 'warn'
            : overview.data
              ? 'ok'
              : 'idle',
      to: '/billing',
    },
    {
      name: 'Errors, last 24 hours',
      detail:
        stats.data && failRate != null
          ? `${formatNumber(stats.data.failed)} failed of ${formatNumber(stats.data.counted)} · ${Math.round(
              (stats.data.successRate ?? 0) * 100,
            )}% fine`
          : 'Waiting for the activity log',
      state: failRate == null ? 'idle' : failRate > 0.05 ? 'bad' : failRate > 0.01 ? 'warn' : 'ok',
      to: '/activity',
    },
    {
      name: 'Feedback inbox',
      detail:
        untriaged.count == null
          ? 'Not available on this API build'
          : untriaged.count === 0
            ? 'Nobody is waiting on us'
            : `${untriaged.count} message(s) nobody has read`,
      state: untriaged.count == null ? 'idle' : untriaged.count > 0 ? 'warn' : 'ok',
      to: '/feedback',
    },
  ]
  const worst = systems.some((x) => x.state === 'bad') ? 'bad' : systems.some((x) => x.state === 'warn') ? 'warn' : 'ok'

  const pending = companies.data?.purchaseRequestsPending ?? 0
  const stat = (w: Pick<Widget, 'id' | 'title' | 'icon'>, value: number | string | null, sub: string, to: string, dark = false): Widget => ({
    ...w, w: 3, h: 2, minW: 2, minH: 2, maxH: 4,
    render: () => <Stat title={w.title} icon={w.icon} value={value} sub={sub} to={to} dark={dark} />,
  })

  const widgets: Widget[] = [
    { id: 'state', title: 'State of TH-Labs', icon: ShieldCheck, w: 6, h: 4, minW: 4, minH: 4, maxH: 6, render: () => <State worst={worst} version={health.data?.version} counted={stats.data?.counted ?? null} rate={stats.data?.successRate ?? null} /> },
    stat({ id: 'users', title: 'Total users', icon: UsersIcon }, users.initialLoading ? null : userRows.length, `${newThisWeek} joined in 7 days`, '/users'),
    stat({ id: 'feedback', title: 'Feedback to triage', icon: MessageSquare }, untriaged.loading ? null : untriaged.count, untriaged.count == null ? 'Not in this API build' : untriaged.count === 0 ? 'The inbox is clear' : 'Nobody has read these yet', '/feedback'),
    stat({ id: 'companies', title: 'Companies', icon: Building2 }, companies.data?.activeOrgs ?? null, pending ? `${pending} waiting for your answer` : 'Active business accounts', pending ? '/companies?tab=requests' : '/companies'),
    stat({ id: 'failures', title: `Failures, ${WINDOW_HOURS} hours`, icon: Zap }, stats.data ? stats.data.failed : null, stats.data ? `${Math.round((stats.data.successRate ?? 0) * 100)}% of ${formatNumber(stats.data.counted)} went fine` : 'Requires the activity log', '/activity', true),
    { id: 'activity', title: 'Recent activity', icon: Activity, w: 8, h: 7, minW: 4, minH: 4, render: () => <RecentActivity rows={recent.data?.rows.filter((r) => !isBackground(r))} names={names} loading={recent.initialLoading} error={recent.error ?? (isMissingRoute(stats.error) ? stats.error : null)} onRetry={recent.refetch} /> },
    { id: 'systems', title: 'System check', icon: ShieldCheck, w: 4, h: 7, minW: 3, minH: 4, render: () => <Systems systems={systems} /> },
    {
      id: 'chart', title: `Activity, last ${WINDOW_HOURS} hours`, icon: BarChart3, w: 6, h: 4, minW: 3, minH: 3, maxH: 8,
      render: () => (
        <Panel title={`Activity, last ${WINDOW_HOURS} hours`} aside={stats.data && <span className="w-chip">{formatNumber(stats.data.total ?? 0)} events</span>}>
          <div className="w-chart">
            {stats.error && !isMissingRoute(stats.error) ? <ErrorState error={stats.error} onRetry={stats.refetch} /> : stats.initialLoading ? <div className="skeleton" style={{ flex: 1 }} /> : stats.data ? <BarChart series={stats.data.series ?? []} /> : <p className="w-quiet">This API build has no activity log.</p>}
          </div>
        </Panel>
      ),
    },
    { id: 'inbox', title: 'Latest feedback', icon: MessageSquare, w: 6, h: 5, minW: 3, minH: 3, render: () => <Inbox q={feedback} /> },
    { id: 'quick', title: 'Quick actions', icon: Zap, w: 6, h: 5, minW: 3, minH: 3, render: () => <Quick /> },
    stat({ id: 'community', title: 'Community', icon: UserPlus }, community.initialLoading ? null : (community.data?.length ?? 0), 'Signups from the website', '/community'),
    stat({ id: 'sales', title: 'Company sales', icon: TrendingUp }, companies.data ? formatCents(companies.data.revenueThisMonthCents) : null, companies.data ? `${companies.data.ordersPaidThisMonth} paid this month` : 'Not in this API build', '/companies'),
    stat({ id: 'plans', title: 'Plans on sale', icon: Tag }, overview.data ? (overview.data.plans?.sellable ?? null) : null, overview.data ? `${overview.data.plans?.total ?? 0} in the catalogue` : 'Requires admin billing', '/billing'),
    {
      id: 'billing', title: 'Can people buy?', icon: CreditCard, w: 6, h: 6, minW: 4, minH: 4,
      render: () => (
        <div className="w-fill" data-grip>
          {isMissingRoute(overview.error) ? (
            <InfoNote title="This API build has no admin billing endpoints" tone="warn">Billing health cannot be checked from here until the API is redeployed.</InfoNote>
          ) : (
            <BillingStatus data={overview.data} loading={overview.initialLoading} error={overview.error} onRetry={overview.refetch} />
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="dash">
      {/* A wrong API base breaks every screen at once and is not any screen's
          own fault, so it is reported once, here, above everything else. */}
      {misrouted && (
        <WrongApiBaseNote
          url={misrouted instanceof ApiError ? misrouted.url : undefined}
          base={API_BASE}
        />
      )}
      {slot && createPortal(<BoardActions />, slot)}
      <div className="dash-actions"><BoardActions /></div>
      {users.error && !isMissingRoute(users.error) && <ErrorState error={users.error} onRetry={users.refetch} />}

      <section className="today" aria-label="Today">
        <strong>Today</strong>
        <span className="today-date"><CalendarDays aria-hidden />{new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
        <div className="today-list">
          <span><Activity aria-hidden />{stats.data ? `${formatNumber(stats.data.total ?? stats.data.counted)} events` : 'No activity data'}<em>24 hours</em></span>
          <Link to="/users"><UserPlus aria-hidden />{newThisWeek} new {newThisWeek === 1 ? 'user' : 'users'} this week</Link>
          <Link to="/companies?tab=requests"><Building2 aria-hidden />{pending ? `${pending} purchase ${pending === 1 ? 'request' : 'requests'}` : 'No purchase requests'}</Link>
          <Link to="/feedback"><MessageSquare aria-hidden />{untriaged.count ? `${untriaged.count} to triage` : 'Inbox is clear'}</Link>
        </div>
        <Link to="/city" className="today-go" aria-label="Open mission control" title="Mission control"><ArrowRight aria-hidden /></Link>
      </section>

      <Board boardKey={`admin:${user?.id ?? 0}`} widgets={widgets} defaults={DEFAULTS} />
    </div>
  )
}

/** Where everything is until someone moves it. */
const DEFAULTS: Record<string, Slot> = {
  state: { x: 0, y: 0, w: 6, h: 4 },
  users: { x: 6, y: 0, w: 3, h: 2 },
  companies: { x: 9, y: 0, w: 3, h: 2 },
  feedback: { x: 6, y: 2, w: 3, h: 2 },
  failures: { x: 9, y: 2, w: 3, h: 2 },
  activity: { x: 0, y: 4, w: 8, h: 7 },
  systems: { x: 8, y: 4, w: 4, h: 7 },
}

/* The widgets. `data-grip` marks where a card can be picked up (board/Board.tsx). */

function Panel({ title, icon: Icon, aside, dark, children }: { title: string; icon?: LucideIcon; aside?: ReactNode; dark?: boolean; children: ReactNode }) {
  return (
    <section className={`w${dark ? ' ink' : ''}`} aria-label={title}>
      <header className="w-head" data-grip>
        {Icon && <span className="w-icon"><Icon aria-hidden /></span>}
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  )
}

const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="w-link">{children}<ArrowRight aria-hidden /></Link>

function Stat({ title, icon: Icon, value, sub, to, dark }: { title: string; icon: LucideIcon; value: number | string | null; sub: string; to: string; dark: boolean }) {
  return (
    <section className={`w${dark ? ' ink' : ''}`} aria-label={title} data-grip>
      <div className="w-stat-top">
        <h2>{title}</h2>
        <Link to={to} className="w-icon" aria-label={`Open ${title}`}><Icon aria-hidden /></Link>
      </div>
      <div className="w-stat-value">{value == null ? '—' : typeof value === 'number' ? <CountUp value={value} /> : value}</div>
      <p className="w-stat-sub">{sub}</p>
    </section>
  )
}

/** Is everything fine, in one look. The bar is the share of requests that worked. */
function State({ worst, version, counted, rate }: { worst: 'ok' | 'warn' | 'bad'; version?: string; counted: number | null; rate: number | null }) {
  const percent = rate == null ? null : Math.round(rate * 1000) / 10
  return (
    <section className="w" aria-label="System status" data-grip>
      <div className="w-chips">
        <span className={`w-chip ${worst === 'ok' ? 'on' : worst}`}>{worst === 'ok' ? 'Running' : worst === 'warn' ? 'Check' : 'Down'}</span>
        {version && <span className="w-chip">v{version}</span>}
      </div>
      <h2 className="w-big">TH-Labs <span>{worst === 'ok' ? 'all systems on' : worst === 'warn' ? 'needs a look' : 'has a problem'}</span></h2>
      <div className="w-bar-text">
        <span>{percent == null ? 'Waiting for the activity log' : `${percent}% of ${formatNumber(counted ?? 0)} requests went fine`}</span>
        <span>last {WINDOW_HOURS} hours</span>
      </div>
      <div className="w-bar" role="progressbar" aria-label="Requests that went fine" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}><i style={{ width: `${percent ?? 0}%` }} /></div>
      <div className="w-actions">
        <Link to="/city" className="w-btn on"><Globe aria-hidden />Mission control</Link>
        <Link to="/users" className="w-btn"><Search aria-hidden />Find a user</Link>
      </div>
    </section>
  )
}

function RecentActivity({ rows, names, loading, error, onRetry }: { rows?: LogRow[]; names: ReadonlyMap<number, string>; loading: boolean; error: Error | null; onRetry: () => void }) {
  const [only, setOnly] = useState<'all' | 'failed'>('all')
  const [ref, fit] = useRows(52, 6)
  const list = (rows ?? []).filter((r) => only === 'all' || !r.success)
  return (
    <Panel
      title="Recent activity"
      aside={
        <>
          <div className="segmented" role="group" aria-label="Show">
            {([['all', 'All'], ['failed', 'Failed']] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={only === k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{label}</button>)}
          </div>
          <More to="/activity">Full log</More>
        </>
      }
    >
      {isMissingRoute(error) ? <p className="w-quiet"><code>/v1/admin/logs</code> is not present in this API build.</p> : error ? <ErrorState error={error} onRetry={onRetry} /> : loading ? <div className="skeleton" style={{ flex: 1, minHeight: 160 }} /> : (
        <div className="w-table w-rows" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="w-table-head"><span>What happened</span><span>Who</span><span>Result</span><span>When</span></div>
          <div className="w-rows" ref={ref}>
            {!list.length && <p className="w-quiet">{only === 'failed' ? 'No failures here. Good.' : 'Nothing recorded yet.'}</p>}
            {list.slice(0, fit).map((r) => (
              <Link to="/activity" className="w-row" key={r.id}>
                <span className="w-who">
                  <span className={`w-icon ${r.success ? 'good' : 'bad'}`}>{r.success ? <Activity aria-hidden /> : <TriangleAlert aria-hidden />}</span>
                  <span className="w-text"><strong>{r.summary}</strong></span>
                </span>
                <span className="w-cut">{whoOf(r, names)}</span>
                <span className="w-cut"><span className={`badge ${r.success ? 'green' : 'red'}`}>{r.success ? 'Done' : 'Failed'}</span></span>
                <time>{relativeTime(r.createdAt)}</time>
              </Link>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

function Systems({ systems }: { systems: { name: string; detail: string; state: 'ok' | 'warn' | 'bad' | 'idle'; to: string }[] }) {
  const [ref, fit] = useRows(70, 5)
  // The ones that need someone come first.
  const order = { bad: 0, warn: 1, idle: 2, ok: 3 }
  return (
    <Panel dark title="System check" icon={ShieldCheck}>
      <div className="w-rows" ref={ref}>
        {[...systems].sort((a, b) => order[a.state] - order[b.state]).slice(0, fit).map((x) => (
          <Link key={x.name} to={x.to} className="w-task">
            <span className="w-text"><strong>{x.name}</strong><span>{x.detail}</span></span>
            <span className={`w-light ${x.state}`}>{x.state === 'ok' ? 'OK' : x.state === 'warn' ? 'Check' : x.state === 'bad' ? 'Down' : '—'}</span>
          </Link>
        ))}
      </div>
      <Link to="/activity" className="w-white">Open the activity log</Link>
    </Panel>
  )
}

function Inbox({ q }: { q: ReturnType<typeof useQuery<Awaited<ReturnType<typeof endpoints.feedback>>>> }) {
  const [ref, fit] = useRows(52, 5)
  return (
    <Panel title="Latest feedback" aside={<More to="/feedback">Inbox</More>}>
      <div className="w-rows" ref={ref}>
        {/* An older API build has no /v1/feedback at all — say so rather than
            showing an empty inbox, which would read as "nobody wrote in". */}
        {isMissingRoute(q.error) ? <p className="w-quiet"><code>/v1/feedback</code> is not present in this API build.</p> : q.error ? <ErrorState error={q.error} onRetry={q.refetch} /> : q.initialLoading ? <div className="skeleton" style={{ height: 120 }} /> : !q.data?.rows.length && <p className="w-quiet">No feedback yet.</p>}
        {q.data?.rows.slice(0, fit).map((r) => (
          <Link to="/feedback" className="w-row" key={r.id}>
            <span className="w-icon"><MessageSquare aria-hidden /></span>
            <span className="w-text"><strong>{r.subject || r.message.split(/\r?\n/, 1)[0]}</strong><span>{r.name || r.email || 'anonymous'} · {r.kind}</span></span>
            <time>{relativeTime(r.createdAt)}</time>
          </Link>
        ))}
      </div>
    </Panel>
  )
}

/** The jobs admins do most. */
const QUICK: { to: string; title: string; sub: string; icon: LucideIcon }[] = [
  { to: '/users', title: 'Find or add a user', sub: 'Accounts, roles, balances', icon: UserPlus },
  { to: '/users', title: 'Gift tokens or minutes', sub: 'Open a user, then Gift', icon: Gift },
  { to: '/feedback', title: 'Answer feedback', sub: 'Bugs, ideas, questions', icon: MessageSquare },
  { to: '/mail', title: 'Send an email', sub: 'To users or the community', icon: Mail },
  { to: '/companies', title: 'Add a company', sub: 'B2B accounts and orders', icon: Building2 },
  { to: '/promo-codes', title: 'Make a promo code', sub: 'Percent off, with limits', icon: Ticket },
  { to: '/billing', title: 'Change prices', sub: 'Plans and tokens', icon: Coins },
  { to: '/city', title: 'Mission control', sub: 'The live office screen', icon: Globe },
]

function Quick() {
  return (
    <Panel title="Quick actions">
      <div className="w-quick">
        {QUICK.map((q) => <Link key={q.title} to={q.to}><span className="w-icon"><q.icon aria-hidden /></span><span className="w-text"><strong>{q.title}</strong><span>{q.sub}</span></span></Link>)}
      </div>
    </Panel>
  )
}
