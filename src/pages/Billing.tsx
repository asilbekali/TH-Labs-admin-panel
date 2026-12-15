import { useMemo, useState, type FormEvent } from 'react'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatCents, formatNumber, formatRealtime, formatTokens } from '../lib/format'
import {
  SLUG_PATTERN,
  OCTO_CURRENCIES,
  packIsWired,
  planIsWired,
  walletOf,
  type BillingPlan,
  type CreateCreditPackInput,
  type CreditPack,
  type UpdateCreditPackInput,
  type UpdatePlanInput,
  type Wallet,
} from '../lib/types'
import { GuardedIconButton } from '../auth/permissions'
import { BillingStatus } from '../components/BillingStatus'
import { ConfirmDialog, Modal } from '../components/Modal'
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
import { IconEdit, IconPlus, IconRefresh, IconTrash } from '../components/icons'

const TIER_TONE: Record<string, string> = { FREE: '', PRO: 'blue', STUDIO: 'violet' }

export function Billing() {
  const overview = useQuery((signal) => endpoints.billingOverview(signal))
  const plans = useQuery((signal) => endpoints.billingPlans(signal))
  const packs = useQuery((signal) => endpoints.creditPacks(signal))

  // All three live behind /admin/billing, so one 404 means the whole feature
  // is absent from this API build rather than any single call failing.
  const missing = isMissingRoute(overview.error) || isMissingRoute(plans.error)

  function refetchAll() {
    overview.refetch()
    plans.refetch()
    packs.refetch()
  }

  const [dubPacks, realtimePacks] = useMemo(() => {
    const all = [...(packs.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
    return [
      all.filter((p) => walletOf(p.wallet) === 'DUB'),
      all.filter((p) => walletOf(p.wallet) === 'REALTIME'),
    ]
  }, [packs.data])

  if (missing) {
    return (
      <>
        <p className="page-intro">
          AI-dubbing plans and token packs, and real-time minute packs. Buyers pay through Octo Bank.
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
            Two products, two wallets that never pay for each other. <strong>AI dubbing</strong> is
            paid in tokens (plans and token packs), <strong>real-time dubbing</strong> in minutes.
            You set the prices here; when someone buys, the API asks <strong>Octo Bank</strong> for
            that amount and Octo runs the payment.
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
        <Kpi
          tone="lime"
          label="Token packs on sale"
          value={packs.data ? dubPacks.filter((p) => p.active && packIsWired(p)).length : null}
          hint={`${dubPacks.length} AI-dubbing packs in total`}
        />
        <Kpi
          tone="peri"
          label="Minute packs on sale"
          value={packs.data ? realtimePacks.filter((p) => p.active && packIsWired(p)).length : null}
          hint={`${realtimePacks.length} real-time packs in total`}
        />
        <Kpi label="Payments" value="Octo Bank" hint="Octo creates and settles each payment" />
      </KpiRow>

      <BillingStatus
        data={overview.data}
        loading={overview.initialLoading}
        error={overview.error}
        onRetry={overview.refetch}
        plans={plans.data ?? null}
        packs={packs.data ?? null}
      />

      <PlansSection query={plans} />
      <CreditPacksSection wallet="DUB" query={packs} rows={dubPacks} />
      <CreditPacksSection wallet="REALTIME" query={packs} rows={realtimePacks} />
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

/* -------------------------------------------------------------------------- */
/* One-time packs — one section per wallet                                     */
/* -------------------------------------------------------------------------- */

/**
 * Everything that differs between the two kinds of pack, in one place, so the
 * section and the modal below never branch on the wallet ad hoc.
 */
const PACK_KIND: Record<
  Wallet,
  {
    title: string
    provider: string
    singular: string
    unitHeader: string
    slugPlaceholder: string
    emptyTitle: string
    emptyMessage: string
  }
> = {
  DUB: {
    title: 'AI dubbing · token packs',
    provider: 'Octo',
    singular: 'token pack',
    unitHeader: 'Tokens',
    slugPlaceholder: 'pack_500',
    emptyTitle: 'No token packs',
    emptyMessage: 'Create one to sell AI-dubbing tokens without a subscription.',
  },
  REALTIME: {
    title: 'Real-time dubbing · minute packs',
    provider: 'Octo',
    singular: 'minute pack',
    unitHeader: 'Minutes',
    slugPlaceholder: 'realtime_10',
    emptyTitle: 'No minute packs — nobody can buy real-time minutes',
    emptyMessage:
      'The Realtime page and the Chrome extension sell realtime_10, realtime_30 and realtime_60. Create them here with a price in UZS or USD.',
  },
}

function CreditPacksSection({
  wallet,
  query,
  rows,
}: {
  wallet: Wallet
  query: ReturnType<typeof useQuery<CreditPack[]>>
  rows: CreditPack[]
}) {
  const { toast, toastError } = useToast()
  const kind = PACK_KIND[wallet]
  const realtime = wallet === 'REALTIME'

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<CreditPack | null>(null)
  const [deleting, setDeleting] = useState<CreditPack | null>(null)

  const remove = useMutation((id: string) => endpoints.deleteCreditPack(id))

  async function confirmDelete() {
    if (!deleting) return
    try {
      await remove.mutate(deleting.id)
      toast(`Deleted pack ${deleting.slug}`)
      setDeleting(null)
      query.refetch()
    } catch (err) {
      toastError(err, 'Could not delete the pack')
    }
  }

  return (
    <div className="section">
      <div className="section-head">
        <h2>{kind.title}</h2>
        <div className="spacer" />
        <button className="btn btn-sm" onClick={query.refetch} disabled={query.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
          <IconPlus />
          New {kind.singular}
        </button>
      </div>

      <InfoNote title="Nothing to attach — just a price">
        When someone buys this pack, the API asks Octo for its price and Octo runs the payment
        (Uzcard, Humo, Visa, Mastercard). {realtime ? 'Minutes' : 'Tokens'} are added once Octo
        confirms it.{' '}
        {realtime
          ? 'Minutes are stored as seconds and never pay for an AI dub.'
          : 'Tokens pay for AI dubs only, never for real-time.'}
      </InfoNote>

      {query.error &&
        (isMissingRoute(query.error) ? (
          <MissingRouteNote what="credit pack" routes={['/v1/admin/billing/credit-packs']} />
        ) : (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ))}

      {query.initialLoading ? (
        <TableSkeleton rows={3} cols={6} />
      ) : (
        !query.error && (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Slug</th>
                  <th>{kind.unitHeader}</th>
                  <th>Price</th>
                  <th>Order</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((pack) => (
                  <tr key={pack.id}>
                    <td>
                      <div className="plan-name">
                        <span className="mono">{pack.slug}</span>
                        {pack.popular && <Badge tone="violet">popular</Badge>}
                      </div>
                    </td>
                    <td className="nowrap">
                      {realtime ? formatRealtime(pack.credits) : formatNumber(pack.credits)}
                    </td>
                    <td className="nowrap">
                      {formatCents(pack.priceCents, pack.currency || 'USD')}
                    </td>
                    <td className="text-muted">{pack.sortOrder}</td>
                    <td>
                      {!pack.active ? (
                        <Badge>Inactive</Badge>
                      ) : !packIsWired(pack) ? (
                        <Badge tone="amber">Cannot be bought</Badge>
                      ) : (
                        <Badge tone="green">
                          <span className="dot" />
                          On sale
                        </Badge>
                      )}
                    </td>
                    <td className="actions">
                      <button
                        className="btn btn-icon"
                        onClick={() => setEditing(pack)}
                        title="Edit pack"
                      >
                        <IconEdit />
                      </button>
                      <GuardedIconButton
                        action="deleting credit packs"
                        title="Delete pack"
                        danger
                        onClick={() => setDeleting(pack)}
                      >
                        <IconTrash />
                      </GuardedIconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <EmptyState title={kind.emptyTitle} message={kind.emptyMessage} />}
          </div>
        )
      )}

      {creating && (
        <CreditPackModal
          wallet={wallet}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            query.refetch()
          }}
        />
      )}

      {editing && (
        <CreditPackModal
          wallet={wallet}
          pack={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            query.refetch()
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title={`Delete this ${kind.singular}?`}
          destructive
          confirmLabel="Delete pack"
          pending={remove.pending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
          message={
            <>
              Pack <strong style={{ color: 'var(--text)' }}>{deleting.slug}</strong> (
              {realtime ? formatRealtime(deleting.credits) : formatTokens(deleting.credits)} for{' '}
              {formatCents(deleting.priceCents)}) will be permanently deleted.
              <p style={{ marginTop: 10 }}>
                A payment still in flight for it will then have nothing to match and will not be
                credited — the customer is charged for nothing. Setting the pack inactive
                instead retires it safely.
              </p>
            </>
          }
        />
      )}
    </div>
  )
}

function CreditPackModal({
  wallet,
  pack,
  onClose,
  onDone,
}: {
  wallet: Wallet
  pack?: CreditPack
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const isEdit = !!pack
  const realtime = wallet === 'REALTIME'
  const kind = PACK_KIND[wallet]

  const [slug, setSlug] = useState(pack?.slug ?? '')
  // A real-time pack is edited in minutes; the API stores seconds.
  const [amount, setAmount] = useState(
    pack ? String(realtime ? pack.credits / 60 : pack.credits) : '',
  )
  const [priceCents, setPriceCents] = useState(String(pack?.priceCents ?? ''))
  const [currency, setCurrency] = useState((pack?.currency ?? (realtime ? 'uzs' : 'usd')).toUpperCase())
  const [popular, setPopular] = useState(pack?.popular ?? false)
  const [sortOrder, setSortOrder] = useState(String(pack?.sortOrder ?? 0))
  const [active, setActive] = useState(pack?.active ?? true)

  const save = useMutation(
    (input: CreateCreditPackInput | UpdateCreditPackInput) =>
      isEdit
        ? endpoints.updateCreditPack(pack.id, input as UpdateCreditPackInput)
        : endpoints.createCreditPack(input as CreateCreditPackInput),
  )

  const slugInvalid = !isEdit && slug.length > 0 && !SLUG_PATTERN.test(slug)
  const currencyError =
    !OCTO_CURRENCIES.includes(currency.trim().toUpperCase())
      ? 'Octo charges in UZS or USD only.'
      : undefined
  // Real-time packs must be a whole number of minutes — the API rejects a
  // seconds count that isn't a multiple of 60.
  const amountNumber = Number(amount)
  const amountInvalid =
    amount !== '' && (!Number.isInteger(amountNumber) || amountNumber < 1)
  const blocked = slugInvalid || amountInvalid || !!currencyError

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (blocked) return

    const base = {
      credits: realtime ? amountNumber * 60 : amountNumber,
      priceCents: Number(priceCents),
      currency: currency.trim().toUpperCase(),
      popular,
      sortOrder: Number(sortOrder),
      active,
    }

    try {
      let warning: string | null | undefined
      if (isEdit) {
        const patch: UpdateCreditPackInput = { ...base }
        warning = (await save.mutate(patch))?.warning
        toast(`Updated pack ${pack.slug}`)
      } else {
        const input: CreateCreditPackInput = {
          ...base,
          slug: slug.trim(),
          wallet,
        }
        warning = (await save.mutate(input))?.warning
        toast(`Created pack ${slug.trim()}`)
      }
      if (warning) toast(warning, 'info')
      onDone()
    } catch (err) {
      toastError(err, isEdit ? 'Could not update the pack' : 'Could not create the pack')
    }
  }

  return (
    <Modal
      title={isEdit ? `Edit pack ${pack.slug}` : `New ${kind.singular}`}
      subtitle={
        isEdit
          ? 'The slug is permanent and cannot be changed.'
          : realtime
            ? 'A one-time purchase of real-time dubbing minutes, paid through Octo.'
            : 'A one-time purchase of AI-dubbing tokens, paid through Octo.'
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={save.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            form="pack-form"
            type="submit"
            disabled={save.pending || blocked}
          >
            {save.pending && <span className="spinner" />}
            {isEdit ? 'Save pack' : 'Create pack'}
          </button>
        </>
      }
    >
      <form id="pack-form" onSubmit={onSubmit}>
        <Field
          label="Slug"
          hint={
            isEdit
              ? 'Permanent — it travels with the order and the payment history.'
              : realtime
                ? 'The site and extension ask for realtime_10, realtime_30 and realtime_60. This cannot be changed later.'
                : 'Lowercase letters, digits, underscore and hyphen. 3–60 characters. This cannot be changed later.'
          }
          error={slugInvalid ? 'Must match ^[a-z0-9_-]{3,60}$' : undefined}
        >
          <input
            className="input mono"
            required
            readOnly={isEdit}
            disabled={isEdit}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder={kind.slugPlaceholder}
          />
        </Field>

        <div className="form-grid">
          <Field
            label={realtime ? 'Minutes' : 'Tokens'}
            hint={
              realtime && !amountInvalid && amount
                ? `Stored as ${formatNumber(amountNumber * 60)} seconds.`
                : undefined
            }
            error={amountInvalid ? 'A whole number, 1 or more.' : undefined}
          >
            <input
              className="input"
              type="number"
              min={1}
              step={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={realtime ? '10' : '500'}
            />
          </Field>
          <Field
            label="Price (minor units: tiyin / cents)"
            hint={formatCents(Number(priceCents), OCTO_CURRENCIES.includes(currency.trim().toUpperCase()) ? currency.trim() : 'USD')}
          >
            <input
              className="input"
              type="number"
              min={0}
              required
              value={priceCents}
              onChange={(e) => setPriceCents(e.target.value)}
            />
          </Field>
          <Field label="Currency" error={currencyError}>
            <input
              className="input"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              placeholder="USD"
            />
          </Field>
          <Field label="Sort order" hint="Lowest first on the pricing page.">
            <input
              className="input"
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            />
          </Field>
        </div>

        <div className="check-row">
          <label className="check">
            <input
              type="checkbox"
              checked={popular}
              onChange={(e) => setPopular(e.target.checked)}
            />
            Highlight as popular
          </label>
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>
        </div>
      </form>
    </Modal>
  )
}
