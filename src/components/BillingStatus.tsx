import { formatNumber } from '../lib/format'
import {
  planIsWired,
  type BillingOverview,
  type BillingPlan,
} from '../lib/types'
import { Badge, ErrorState, StatusRow } from './ui'
import { IconRefresh } from './icons'

/* -------------------------------------------------------------------------- */
/* Billing health                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Can people buy right now? Every payment goes through Octo Bank: the API
 * asks Octo for an amount and Octo creates and settles the transaction. The
 * team does not run Octo, so this card checks only what admins control —
 * that each plan has a price Octo can charge — and passes on anything
 * the API reports about Octo for the developers.
 */
export function BillingStatus({
  data,
  loading,
  error,
  onRetry,
  plans = null,
}: {
  data: BillingOverview | null
  loading: boolean
  error: Error | null
  onRetry: () => void
  /** The plan list; null while loading or where the screen does not load it. */
  plans?: BillingPlan[] | null
}) {
  if (loading) {
    return <div className="skeleton" style={{ height: 150, marginBottom: 20 }} />
  }
  if (error) return <ErrorState error={error} onRetry={onRetry} />
  if (!data) return null

  const octoDown = data.octo?.configured === false
  const octoTest = data.octo?.testMode === true

  const activePlans = (plans ?? []).filter((p) => p.sellable && p.active)
  const unpricedPlans = activePlans.filter((p) => !planIsWired(p))

  const ready = !octoDown && !unpricedPlans.length

  return (
    <div className="section">
      <div className="card card-pad">
        <div className="status-head">
          <h2>Can people buy right now?</h2>
          <div className="spacer" />
          <Badge tone="violet">Payments · Octo Bank{octoTest ? ' (test)' : ''}</Badge>
          <button className="btn btn-sm" onClick={onRetry}>
            <IconRefresh />
            Refresh
          </button>
        </div>

        <div className="status-list">
          {octoDown ? (
            <StatusRow severity="critical" title="The API cannot reach Octo">
              Nobody can pay until this is fixed on the server. Tell the developers: the API reports
              Octo as not set up.
            </StatusRow>
          ) : (
            <StatusRow severity="ok" title="Payments go through Octo Bank">
              When someone buys, the API asks Octo for the amount and Octo runs the payment. Tokens or
              minutes are added once Octo confirms it.
            </StatusRow>
          )}

          {octoTest && (
            <StatusRow severity="warn" title="Octo is in test mode">
              Buyers get tokens without being charged. The developers switch this off on the server.
            </StatusRow>
          )}

          {plans != null && unpricedPlans.length > 0 && (
            <StatusRow severity="warn" title={`${unpricedPlans.length} plan(s) need a price`}>
              Active but priced at zero, so they cannot be bought:{' '}
              {unpricedPlans.map((p) => `${p.tier}/${p.cycle}`).join(', ')}.
            </StatusRow>
          )}

          {ready && plans != null && (
            <StatusRow severity="ok" title="Everything is on sale">
              {activePlans.length} plan(s), and tokens in any amount.
            </StatusRow>
          )}
        </div>

        <div className="status-facts">
          <Fact
            label="Paid plans"
            value={plans ? `${activePlans.length} active / ${plans.filter((p) => p.sellable).length}` : `${data.plans?.total ?? 0} in total`}
          />
          <Fact label="Dub tokens per minute" value={formatNumber(data.tariff?.creditsPerMinute)} />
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
