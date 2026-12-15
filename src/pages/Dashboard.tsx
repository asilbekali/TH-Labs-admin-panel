import { useState } from 'react'
import { Link } from 'react-router-dom'
import { API_BASE, ApiError, endpoints, isMissingRoute, isWrongApiBase } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { useFeedbackInbox } from '../lib/feedbackInbox'
import { formatDateTime, formatNumber, isWithinDays, relativeTime } from '../lib/format'
import { KIND_TONE, STATUS_TONE, UNTRIAGED, type FeedbackKind, type FeedbackStatus } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { BillingStatus } from '../components/BillingStatus'
import {
  BarChart,
  Badge,
  EmptyState,
  ErrorState,
  InfoNote,
  WrongApiBaseNote,
} from '../components/ui'
import {
  IconActivity,
  IconAlert,
  IconBuilding,
  IconCard,
  IconCoin,
  IconGift,
  IconGlobe,
  IconList,
  IconMail,
  IconMessage,
  IconPulse,
  IconTicket,
  IconUserPlus,
  IconUsers,
} from '../components/icons'
import { Kpi, KpiRow, Panel } from '../components/page'
import { ArrowRight } from 'lucide-react'

/** The stats window the dashboard chart covers. */
const WINDOW_HOURS = 24

export function Dashboard() {
  const { user } = useAuth()

  const overview = useQuery((signal) => endpoints.billingOverview(signal))
  const users = useQuery((signal) => endpoints.users(signal))
  const community = useQuery((signal) => endpoints.community(signal))

  // Pinned once per mount: recomputing this on every render would give the
  // query a new key each time and refetch the chart in a loop.
  const [from] = useState(() => new Date(Date.now() - WINDOW_HOURS * 3_600_000).toISOString())
  const stats = useQuery((signal) => endpoints.logStats({ bucket: 'hour', from }, signal), [from])
  const recent = useQuery((signal) => endpoints.logs({ limit: 8 }, signal))

  // Newest first is the API's own order for the inbox, so an unfiltered first
  // page is already "the latest five".
  const feedback = useQuery((signal) => endpoints.feedback({ limit: 5 }, signal))
  const untriaged = useFeedbackInbox()

  const userRows = users.data ?? []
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
    icon: React.ReactNode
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
      icon: <IconPulse />,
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
      icon: <IconActivity />,
    },
    {
      name: 'Payments · Octo Bank',
      detail:
        overview.data?.octo?.configured === false
          ? 'The API cannot reach Octo'
          : overview.data?.octo?.testMode
            ? 'Test mode: nobody is charged'
            : 'Octo runs every payment',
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
      icon: <IconCard />,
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
      icon: <IconAlert />,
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
      icon: <IconMessage />,
    },
  ]
  const worst = systems.some((x) => x.state === 'bad') ? 'bad' : systems.some((x) => x.state === 'warn') ? 'warn' : 'ok'
  const first = user?.name?.split(' ')[0] || user?.email
  const hour = new Date().getHours()
  const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <>
      {/* A wrong API base breaks every screen at once and is not any screen's
          own fault, so it is reported once, here, above everything else. */}
      {misrouted && (
        <WrongApiBaseNote
          url={misrouted instanceof ApiError ? misrouted.url : undefined}
          base={API_BASE}
        />
      )}

      {/* ---------------------------- command center ---------------------------- */}
      <section className="cc-hero" aria-label="System status">
        <div className="cc-hello">
          <span className={`cc-state ${worst}`}>
            <span className="cc-state-dot" />
            {worst === 'ok' ? 'All systems running' : worst === 'warn' ? 'Something needs a look' : 'Something is down'}
          </span>
          <h2>
            {greeting}, {first}. <span>TH-Labs is in your hands.</span>
          </h2>
          <p>
            The whole AI platform at a glance: who is using it, what it earns, and anything that needs
            you. Every light on the right opens the screen that fixes it.
          </p>
          <div className="cc-hello-actions">
            <Link to="/city" className="btn">
              <IconGlobe />
              Open mission control
              <ArrowRight strokeWidth={2} aria-hidden />
            </Link>
            <Link to="/users" className="btn alt">
              <IconUsers />
              Find a user
            </Link>
          </div>
        </div>
        <div className="cc-systems">
          <div className="cc-systems-head">System check</div>
          {systems.map((x) => (
            <Link key={x.name} to={x.to} className="cc-sys">
              <span className="cc-sys-icon">{x.icon}</span>
              <span className="cc-sys-text">
                <strong>{x.name}</strong>
                <span>{x.detail}</span>
              </span>
              <span className={`cc-light ${x.state}`}>
                {x.state === 'ok' ? 'OK' : x.state === 'warn' ? 'Check' : x.state === 'bad' ? 'Down' : '—'}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------ live numbers ----------------------------- */}
      <KpiRow>
        <Kpi
          tone="lime"
          icon={<IconUsers />}
          label="Total users"
          value={users.initialLoading ? null : userRows.length}
          hint={`${newThisWeek} joined in the last 7 days`}
        />
        <Kpi
          tone={untriaged.count ? 'peri' : 'plain'}
          icon={<IconMessage />}
          label="Feedback to triage"
          value={untriaged.loading ? null : untriaged.count}
          hint={
            untriaged.count == null
              ? 'Requires the feedback endpoints'
              : untriaged.count === 0
                ? 'Nothing waiting — the inbox is clear'
                : 'Nobody has looked at these yet'
          }
        />
        <Kpi
          icon={<IconList />}
          label="Community"
          value={community.initialLoading ? null : (community.data?.length ?? 0)}
          hint="Signups from the landing page"
        />
        <Kpi
          icon={<IconCard />}
          label="Plans on sale"
          value={overview.data ? (overview.data.plans?.sellable ?? null) : null}
          hint={overview.data ? `${overview.data.plans?.total ?? 0} in the catalogue` : 'Requires admin billing'}
        />
        <Kpi
          tone={stats.data && stats.data.failed > 0 ? 'danger' : 'plain'}
          icon={<IconPulse />}
          label={`Failures · ${WINDOW_HOURS}h`}
          value={stats.data ? stats.data.failed : null}
          hint={
            stats.data
              ? `${Math.round((stats.data.successRate ?? 0) * 100)}% success across ${formatNumber(stats.data.counted)} events`
              : 'Requires the activity log'
          }
        />
      </KpiRow>

      {users.error && !isMissingRoute(users.error) && (
        <ErrorState error={users.error} onRetry={users.refetch} />
      )}

      {/* ------------------------------ quick actions ----------------------------- */}
      <Panel title="What do you want to do?" meta="The jobs admins do most, one tap away">
        <div className="quick">
          {QUICK.map((q) => (
            <Link key={q.to + q.title} to={q.to} className="quick-tile">
              <span className="quick-icon">{q.icon}</span>
              <span className="quick-text">
                <strong>{q.title}</strong>
                <span>{q.sub}</span>
              </span>
            </Link>
          ))}
        </div>
      </Panel>

      {/* --------------------------- activity + inbox ---------------------------- */}
      <div className="grid-main" style={{ marginTop: 24 }}>
        <Panel
          title={`Activity · last ${WINDOW_HOURS} hours`}
          meta={stats.data?.avgDurationMs != null ? `avg ${Math.round(stats.data.avgDurationMs)}ms per request` : undefined}
          actions={
            <Link className="btn btn-sm" to="/activity">
              Open the log
              <ArrowRight strokeWidth={2} aria-hidden />
            </Link>
          }
        >
          {isMissingRoute(stats.error) ? (
            <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
              <code>/v1/admin/logs/stats</code> is not present in this API build.
            </p>
          ) : stats.error ? (
            <ErrorState error={stats.error} onRetry={stats.refetch} />
          ) : stats.initialLoading ? (
            <div className="skeleton" style={{ height: 120 }} />
          ) : (
            <>
              <BarChart series={stats.data?.series ?? []} />
              <div className="chart-foot">
                <span>
                  <span className="swatch ok" /> succeeded
                </span>
                <span>
                  <span className="swatch failed" /> failed
                </span>
                <div className="spacer" />
                {/* Never let a capped count imply the chart is the whole window. */}
                {stats.data?.truncated ? (
                  <span className="text-warn">
                    Showing the first {formatNumber(stats.data.counted)} events — the window holds
                    more.
                  </span>
                ) : (
                  <span className="text-faint">
                    {formatNumber(stats.data?.total ?? 0)} events in this window.
                  </span>
                )}
              </div>
            </>
          )}
        </Panel>

        <Panel
          title="Latest feedback"
          meta={untriaged.count ? `${untriaged.count} to triage` : undefined}
          pad={false}
          actions={
            <Link className="btn btn-sm" to="/feedback">
              Inbox
              <ArrowRight strokeWidth={2} aria-hidden />
            </Link>
          }
        >
        <div>
          {/* An older API build has no /v1/feedback at all — say so rather than
              showing an empty inbox, which would read as "nobody wrote in". */}
          {isMissingRoute(feedback.error) ? (
            <div style={{ padding: 16 }}>
              <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
                <code>/v1/feedback</code> is not present in this API build, so messages cannot be
                read from here yet.
              </p>
            </div>
          ) : feedback.error ? (
            <ErrorState error={feedback.error} onRetry={feedback.refetch} />
          ) : feedback.initialLoading ? (
            <div style={{ padding: 16, display: 'grid', gap: 10 }}>
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 16 }} />
              ))}
            </div>
          ) : feedback.data?.rows.length ? (
            <div className="feed">
              {feedback.data.rows.map((row) => (
                <Link
                  className={`feed-item log${row.status === UNTRIAGED ? ' unread' : ''}`}
                  to="/feedback"
                  key={row.id}
                >
                  <span
                    className={`log-marker${row.status === UNTRIAGED ? ' new' : ''}`}
                  />
                  <div className="feed-body">
                    <div className="feed-title">
                      <span className="log-actor">{row.name || row.email || 'anonymous'}</span>
                      <span className="log-dash"> — </span>
                      {row.subject || row.message.split(/\r?\n/, 1)[0]}
                    </div>
                    <div className="feed-meta">
                      <Badge tone={STATUS_TONE[row.status as FeedbackStatus] ?? ''}>
                        {row.status}
                      </Badge>
                      <Badge tone={KIND_TONE[row.kind as FeedbackKind] ?? ''}>{row.kind}</Badge>
                    </div>
                  </div>
                  <div className="feed-time" title={formatDateTime(row.createdAt)}>
                    {relativeTime(row.createdAt)}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No feedback yet" />
          )}
        </div>
        </Panel>
      </div>

      {/* ---------------------------- recent activity ---------------------------- */}
      <Panel
        title="Recent activity"
        meta="Who did what, newest first"
        pad={false}
        actions={
          <Link className="btn btn-sm" to="/activity">
            Full log
            <ArrowRight strokeWidth={2} aria-hidden />
          </Link>
        }
      >
        <div>
          {isMissingRoute(recent.error) || isMissingRoute(stats.error) ? (
            <div style={{ padding: 16 }}>
              <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
                <code>/v1/admin/logs</code> is not present in this API build, so there is no
                activity to show yet. Redeploy the API to light this up.
              </p>
            </div>
          ) : recent.error ? (
            <ErrorState error={recent.error} onRetry={recent.refetch} />
          ) : recent.initialLoading ? (
            <div style={{ padding: 16, display: 'grid', gap: 10 }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 16 }} />
              ))}
            </div>
          ) : recent.data?.rows.length ? (
            <div className="feed">
              {recent.data.rows.map((row) => (
                <Link className={`feed-item log${row.success ? '' : ' failed'}`} to="/activity" key={row.id}>
                  <span className={`log-marker${row.success ? '' : ' failed'}`} />
                  <div className="feed-body">
                    <div className="feed-title">
                      <span className="log-actor">{row.actorEmail ?? 'system'}</span>
                      <span className="log-dash"> — </span>
                      {row.summary}
                    </div>
                    <div className="feed-meta">
                      <code>{row.action}</code>
                    </div>
                  </div>
                  <div className="feed-time" title={formatDateTime(row.createdAt)}>
                    {relativeTime(row.createdAt)}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="Nothing recorded yet" />
          )}
        </div>
      </Panel>

      {/* ------------------------------ billing health ------------------------------ */}
      <div style={{ marginTop: 24 }}>
        {isMissingRoute(overview.error) ? (
          <InfoNote title="This API build has no admin billing endpoints" tone="warn">
            <code>/v1/admin/billing/overview</code> answered <code>404</code>, so billing health
            cannot be checked from here until the API is redeployed.
          </InfoNote>
        ) : (
          <BillingStatus
            data={overview.data}
            loading={overview.initialLoading}
            error={overview.error}
            onRetry={overview.refetch}
          />
        )}
      </div>
    </>
  )
}

/** The jobs admins do most, as big tiles on the command center. */
const QUICK = [
  { to: '/users', title: 'Find or add a user', sub: 'Accounts, roles, balances', icon: <IconUserPlus /> },
  { to: '/users', title: 'Gift tokens or minutes', sub: 'Open a user, then Gift', icon: <IconGift /> },
  { to: '/feedback', title: 'Answer feedback', sub: 'Bugs, ideas, questions', icon: <IconMessage /> },
  { to: '/mail', title: 'Send an email', sub: 'To users or the community', icon: <IconMail /> },
  { to: '/promo-codes', title: 'Make a promo code', sub: 'Percent off, with limits', icon: <IconTicket /> },
  { to: '/companies', title: 'Add a company', sub: 'B2B accounts and orders', icon: <IconBuilding /> },
  { to: '/billing', title: 'Change prices', sub: 'Plans and packs', icon: <IconCoin /> },
  { to: '/city', title: 'Mission control', sub: 'The live office screen', icon: <IconGlobe /> },
]
