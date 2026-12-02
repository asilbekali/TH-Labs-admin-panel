import { formatNumber } from '../lib/format'
import { packIsWired, type BillingOverview, type CreditPack } from '../lib/types'
import { Badge, CopyValue, ErrorState, StatusRow } from './ui'
import { IconRefresh } from './icons'

/* -------------------------------------------------------------------------- */
/* Billing health                                                              */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */

export function BillingStatus({
  data,
  loading,
  error,
  onRetry,
  realtimePacks = null,
}: {
  data: BillingOverview | null
  loading: boolean
  error: Error | null
  onRetry: () => void
  /** REALTIME packs from the pack list; null while it is still loading. */
  realtimePacks?: CreditPack[] | null
}) {
  if (loading) {
    return <div className="skeleton" style={{ height: 150, marginBottom: 20 }} />
  }
  if (error) return <ErrorState error={error} onRetry={onRetry} />
  if (!data) return null

  const planIssues = data.plans?.unconfigured ?? []
  const packIssues = data.creditPacks?.unconfigured ?? []

  // Octo health. The overview may report it directly; the pack list always
  // tells us whether any minute pack can actually be bought.
  const octoConfigured = data.octo?.configured
  const octoTest = data.octo?.testMode === true
  const sellableMinutePacks = (realtimePacks ?? []).filter((p) => p.active && packIsWired(p))
  const unattachedMinutePacks = (realtimePacks ?? []).filter((p) => p.active && !packIsWired(p))
  const realtimeOnSale = realtimePacks == null || sellableMinutePacks.length > 0

  const ready =
    data.canGrantCredits &&
    !planIssues.length &&
    !packIssues.length &&
    realtimeOnSale &&
    octoConfigured !== false &&
    !octoTest &&
    !unattachedMinutePacks.length

  return (
    <div className="section">
      {/*
        Without the Lemon Squeezy API key the API cannot ask LS whether an order
        was paid, so nothing can ever be credited. It gets the loudest treatment
        on the page and sits above everything else.
      */}
      {!data.canGrantCredits && (
        <div className="alert critical" style={{ marginBottom: 14 }}>
          <div className="alert-body">
            <strong>AI-dubbing purchases cannot grant tokens.</strong>
            Until <code>LEMONSQUEEZY_API_KEY</code> is set on the API there is no way to verify
            that a plan or token-pack order was paid, so the site keeps those Buy buttons disabled.
            Real-time minutes go through Octo and are not affected.
          </div>
        </div>
      )}

      <div className="card card-pad">
        <div className="status-head">
          <h2>Billing health</h2>
          <div className="spacer" />
          <Badge>AI dubbing · {data.provider === 'lemonsqueezy' ? 'Lemon Squeezy' : data.provider}</Badge>
          <Badge tone="violet">Real-time · Octo{octoTest ? ' (test)' : ''}</Badge>
          <button className="btn btn-sm" onClick={onRetry}>
            <IconRefresh />
            Refresh
          </button>
        </div>

        <div className="status-list">
          <StatusRow
            severity={data.canGrantCredits ? 'ok' : 'critical'}
            title={
              data.canGrantCredits
                ? 'Lemon Squeezy API key configured'
                : 'Lemon Squeezy API key NOT configured'
            }
          >
            {data.canGrantCredits
              ? 'AI-dubbing plan and token-pack orders are verified with Lemon Squeezy and credited.'
              : 'Set LEMONSQUEEZY_API_KEY on the API.'}
          </StatusRow>

          <StatusRow severity="ok" title="Lemon Squeezy needs no webhook">
            {data.webhook?.note ??
              'Purchases are found by polling the Lemon Squeezy API for the account’s orders.'}
          </StatusRow>

          {octoConfigured === false && (
            <StatusRow severity="critical" title="Octo NOT configured">
              Set <code>OCTO_SHOP_ID</code> and <code>OCTO_SECRET</code> on the API (Octo personal
              cabinet → shop). Until then no real-time checkout can be created.
            </StatusRow>
          )}

          {octoTest && (
            <StatusRow severity="warn" title="Octo is in test mode">
              Payments are created with <code>test: true</code> — buyers get minutes without being
              charged. Turn it off before going live.
            </StatusRow>
          )}

          {data.octo?.notifyUrl && (
            <StatusRow severity="ok" title="Octo notification URL">
              Set this as the notify URL in the Octo cabinet: <CopyValue value={data.octo.notifyUrl} />
            </StatusRow>
          )}

          {realtimePacks != null && !sellableMinutePacks.length && (
            <StatusRow severity="critical" title="No real-time minutes are on sale">
              No active minute pack has a price Octo can charge, so the Realtime page and the
              extension have nothing to sell. Add realtime_10 / _30 / _60 below.
            </StatusRow>
          )}

          {unattachedMinutePacks.length > 0 && (
            <StatusRow
              severity="warn"
              title={`${unattachedMinutePacks.length} minute pack(s) cannot be bought`}
            >
              Needs a price in UZS or USD: {unattachedMinutePacks.map((p) => p.slug).join(', ')}.
            </StatusRow>
          )}

          {realtimePacks != null && sellableMinutePacks.length > 0 && octoConfigured !== false && (
            <StatusRow severity="ok" title="Real-time minutes are on sale through Octo">
              {sellableMinutePacks.length} minute pack(s) on sale:{' '}
              {sellableMinutePacks.map((p) => p.slug).join(', ')}.
            </StatusRow>
          )}

          {planIssues.length > 0 && (
            <StatusRow severity="warn" title={`${planIssues.length} AI-dubbing plan(s) cannot be bought`}>
              Missing a checkout link or variant id: {planIssues.join(', ')}.
            </StatusRow>
          )}

          {packIssues.length > 0 && (
            <StatusRow
              severity="warn"
              title={`${packIssues.length} pack(s) cannot be bought`}
            >
              Not wired to a checkout: {packIssues.join(', ')}.
            </StatusRow>
          )}

          {ready && (
            <StatusRow severity="ok" title="Everything is wired up">
              {data.plans?.sellable ?? 0} of {data.plans?.total ?? 0} plans and{' '}
              {data.creditPacks?.active ?? 0} of {data.creditPacks?.total ?? 0} packs are ready to
              sell, across both wallets.
            </StatusRow>
          )}
        </div>

        {data.successUrl && (
          <div className="status-success-url">
            <div className="fact-key">Success URL</div>
            <CopyValue value={data.successUrl} />
            <p className="text-muted" style={{ marginTop: 6, fontSize: 13 }}>
              Set this as the redirect / confirmation button link on every Lemon Squeezy product,
              so buyers come straight back and are credited in seconds. Without it they are still
              credited by the background poll within about five minutes.
            </p>
          </div>
        )}

        <div className="status-facts">
          <Fact label="Dub plans" value={`${data.plans?.sellable ?? 0} sellable / ${data.plans?.total ?? 0}`} />
          <Fact
            label="Packs (both wallets)"
            value={`${data.creditPacks?.active ?? 0} active / ${data.creditPacks?.total ?? 0}`}
          />
          <Fact
            label="Dub tokens per minute"
            value={formatNumber(data.tariff?.creditsPerMinute)}
          />
          {Object.entries(data.qualityCost ?? {}).map(([quality, cost]) => (
            <Fact key={quality} label={`Dub cost · ${quality}`} value={`${formatNumber(cost)} tokens`} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact">
      <div className="fact-key">{label}</div>
      <div className="fact-val">{value}</div>
    </div>
  )
}

