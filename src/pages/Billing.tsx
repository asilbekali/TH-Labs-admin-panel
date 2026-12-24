import { useState, type FormEvent } from 'react'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatCents, formatNumber } from '../lib/format'
import {
  planIsWired,
  type BillingPlan,
  type UpdatePlanInput,
} from '../lib/types'
import { BillingStatus } from '../components/BillingStatus'
import { useToast } from '../components/Toast'
import { Kpi, KpiRow, PageHero } from '../components/page'
import {
  Badge,
  EmptyState,
  ErrorState,
  Field,
  InfoNote,
  MissingRouteNote,
  TableSkeleton,
} from '../components/ui'
import { IconEdit, IconRefresh } from '../components/icons'

const TIER_TONE: Record<string, string> = { FREE: '', PRO: 'blue', STUDIO: 'violet' }

export function Billing() {
  const overview = useQuery((signal) => endpoints.billingOverview(signal))
  const plans = useQuery((signal) => endpoints.billingPlans(signal))

  // Both live behind /admin/billing, so one 404 means the whole feature
  // is absent from this API build rather than any single call failing.
  const missing = isMissingRoute(overview.error) || isMissingRoute(plans.error)

  function refetchAll() {
    overview.refetch()
    plans.refetch()
  }

  if (missing) {
    return (
      <>
        <p className="page-intro">
          The plans we sell. Buyers pay through Octo Bank.
        </p>
        <MissingRouteNote
          what="admin billing"
          routes={['/v1/admin/billing/overview', '/v1/admin/billing/plans']}
        />
        <div style={{ marginTop: 14 }}>
          <button className="btn" onClick={refetchAll}>
            <IconRefresh />
            Try again
          </button>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHero
        eyebrow="Money in"
        title="What we sell"
        sub={
          <>
            Private accounts buy tokens in any amount, or a plan. Companies pay the price in their deal. Every
            payment goes through <strong>Octo Bank</strong>. Here you change the plans.
          </>
        }
        actions={
          <button className="btn" onClick={refetchAll}>
            <IconRefresh />
            Refresh all
          </button>
        }
      />

      <KpiRow>
        <Kpi
          tone="ink"
          label="Plans on sale"
          value={plans.data ? plans.data.filter((p) => p.active && planIsWired(p)).length : null}
          hint={plans.data ? `of ${plans.data.filter((p) => p.sellable).length} paid plans` : 'Loading…'}
        />
        <Kpi tone="lime" label="Tokens, private accounts" value="$0.25 / min" hint="Any amount, AI dubbing and real-time. 10 tokens = 1 minute" />
        <Kpi tone="peri" label="Tokens, companies" value="Per deal" hint="10% off from 100 hours in one purchase, 20% from 150" />
        <Kpi label="Payments" value="Octo Bank" hint="Octo creates and settles each payment" />
      </KpiRow>

      <BillingStatus
        data={overview.data}
        loading={overview.initialLoading}
        error={overview.error}
        onRetry={overview.refetch}
        plans={plans.data ?? null}
      />

      <PlansSection query={plans} />
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Plans                                                                       */
/* -------------------------------------------------------------------------- */

function PlansSection({ query }: { query: ReturnType<typeof useQuery<BillingPlan[]>> }) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const rows = query.data ?? []

  return (
    <div className="section">
      <div className="section-head">
        <h2>AI dubbing · plans</h2>
        <div className="spacer" />
        <button className="btn btn-sm" onClick={query.refetch} disabled={query.loading}>
          <IconRefresh />
          Refresh
        </button>
      </div>

      <InfoNote title="Plans are fixed — set their price and tokens here">
        Every plan grants AI-dubbing tokens only; real-time minutes are never part of a plan.
        Plans cannot be created or deleted. When someone buys one, the API asks Octo for the price
        set here. Untick Active to take a plan off sale.
      </InfoNote>

      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}

      {query.initialLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : (
        !query.error && (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Price</th>
                  <th>Tokens</th>
                  <th>Grant</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    plan={plan}
                    editing={editingId === plan.id}
                    onEdit={() => setEditingId(plan.id)}
                    onClose={() => setEditingId(null)}
                    onSaved={() => {
                      setEditingId(null)
                      query.refetch()
                    }}
                  />
                ))}
              </tbody>
            </table>
            {!rows.length && <EmptyState title="No plans returned" />}
          </div>
        )
      )}
    </div>
  )
}

function PlanRow({
  plan,
  editing,
  onEdit,
  onClose,
  onSaved,
}: {
  plan: BillingPlan
  editing: boolean
  onEdit: () => void
  onClose: () => void
  onSaved: () => void
}) {
  return (
    <>
      <tr className={editing ? 'row-editing' : undefined}>
        <td>
          <div className="plan-name">
            <Badge tone={TIER_TONE[plan.tier] ?? ''}>{plan.tier}</Badge>
            <span className="text-muted">{plan.cycle}</span>
          </div>
        </td>
        <td className="nowrap">{formatCents(plan.priceCents)}</td>
        <td className="nowrap">
          {formatNumber(plan.creditsGranted)}
          {plan.grantsPerPeriod > 1 && (
            <span className="text-faint"> × {plan.grantsPerPeriod}</span>
          )}
        </td>
        <td className="nowrap text-muted">every {plan.grantDays}d</td>
        <td>
          <PlanStatus plan={plan} />
        </td>
        <td className="actions">
          <button
            className="btn btn-icon"
            onClick={editing ? onClose : onEdit}
            title={editing ? 'Close editor' : 'Edit plan'}
          >
            <IconEdit />
          </button>
        </td>
      </tr>

      {editing && (
        <tr className="row-editor">
          <td colSpan={6}>
            <PlanEditor plan={plan} onCancel={onClose} onSaved={onSaved} />
          </td>
        </tr>
      )}
    </>
  )
}

function PlanStatus({ plan }: { plan: BillingPlan }) {
  if (!plan.sellable) return <Badge>Not for sale</Badge>
  if (!plan.active) return <Badge>Inactive</Badge>
  if (!planIsWired(plan)) return <Badge tone="amber">Needs a price</Badge>
  return (
    <Badge tone="green">
      <span className="dot" />
      On sale
    </Badge>
  )
}

/**
 * Inline plan editor.
 *
 * Every field on the PATCH body is optional, so only what actually changed is
 * sent — otherwise saving one field would rewrite the others with whatever was
 * on screen when the form opened.
 */
function PlanEditor({
  plan,
  onCancel,
  onSaved,
}: {
  plan: BillingPlan
  onCancel: () => void
  onSaved: () => void
}) {
  const { toast, toastError } = useToast()

  const [priceCents, setPriceCents] = useState(String(plan.priceCents))
  const [creditsGranted, setCreditsGranted] = useState(String(plan.creditsGranted))
  const [grantDays, setGrantDays] = useState(String(plan.grantDays))
  const [grantsPerPeriod, setGrantsPerPeriod] = useState(String(plan.grantsPerPeriod))
  const [active, setActive] = useState(plan.active)

  const update = useMutation((input: UpdatePlanInput) => endpoints.updatePlan(plan.id, input))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()

    const patch: UpdatePlanInput = {}
    if (Number(priceCents) !== plan.priceCents) patch.priceCents = Number(priceCents)
    if (Number(creditsGranted) !== plan.creditsGranted) {
      patch.creditsGranted = Number(creditsGranted)
    }
    if (Number(grantDays) !== plan.grantDays) patch.grantDays = Number(grantDays)
    if (Number(grantsPerPeriod) !== plan.grantsPerPeriod) {
      patch.grantsPerPeriod = Number(grantsPerPeriod)
    }
    if (active !== plan.active) patch.active = active

    if (!Object.keys(patch).length) {
      onCancel()
      return
    }

    try {
      const saved = await update.mutate(patch)
      toast(
        saved?.row && saved.row.active && planIsWired(saved.row)
          ? `${plan.tier}/${plan.cycle} is on sale`
          : `${plan.tier}/${plan.cycle} updated`,
      )
      if (saved?.warning) toast(saved.warning, 'info')
      onSaved()
    } catch (err) {
      // 400 (malformed link / variant) and 409 (variant already attached
      // elsewhere) are written for this audience — show them as-is.
      toastError(err, 'Could not update the plan')
    }
  }

  const creditsPerPeriod = Number(creditsGranted) * Number(grantsPerPeriod)

  return (
    <form className="inline-editor" onSubmit={onSubmit}>
      {!plan.sellable && (
        <div className="inline-editor-main">
          <InfoNote title="The FREE tier is never sold">Its price is not used.</InfoNote>
        </div>
      )}

      <div className="inline-editor-grid">
        <Field label="Price (cents)" hint={formatCents(Number(priceCents))}>
          <input
            className="input"
            type="number"
            min={0}
            value={priceCents}
            onChange={(e) => setPriceCents(e.target.value)}
          />
        </Field>
        <Field label="Tokens granted">
          <input
            className="input"
            type="number"
            min={0}
            value={creditsGranted}
            onChange={(e) => setCreditsGranted(e.target.value)}
          />
        </Field>
        <Field label="Grant every (days)">
          <input
            className="input"
            type="number"
            min={1}
            value={grantDays}
            onChange={(e) => setGrantDays(e.target.value)}
          />
        </Field>
        <Field
          label="Grants per period"
          hint={
            Number.isFinite(creditsPerPeriod)
              ? `${formatNumber(creditsPerPeriod)} tokens per period`
              : undefined
          }
        >
          <input
            className="input"
            type="number"
            min={1}
            value={grantsPerPeriod}
            onChange={(e) => setGrantsPerPeriod(e.target.value)}
          />
        </Field>
      </div>

      <div className="inline-editor-foot">
        <label className="check">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active
        </label>
        <div className="spacer" />
        <button type="button" className="btn btn-sm" onClick={onCancel} disabled={update.pending}>
          Cancel
        </button>
        <button
          className="btn btn-primary btn-sm"
          type="submit"
          disabled={update.pending}
        >
          {update.pending && <span className="spinner" />}
          Save plan
        </button>
      </div>
    </form>
  )
}
