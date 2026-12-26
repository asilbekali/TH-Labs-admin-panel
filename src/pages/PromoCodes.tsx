import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatCents, formatDate, formatDateTime, formatNumber, relativeTime } from '../lib/format'
import type { CreatePromoInput, PromoCode, PromoProduct, PromoScope, UpdatePromoInput } from '../lib/types'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import {
  Badge,
  EmptyState,
  ErrorState,
  Field,
  MissingRouteNote,
  TableSkeleton,
} from '../components/ui'
import { IconEdit, IconEye, IconPlus, IconRefresh, IconSearch, IconTrash } from '../components/icons'

const SCOPE_LABEL: Record<PromoScope, string> = {
  B2C: 'Private buyers',
  B2B: 'Companies',
  ALL: 'Everyone',
}

const PRODUCT_LABEL: Record<PromoProduct, string> = {
  ALL: 'Both products',
  AI_DUBBING: 'AI dubbing',
  REALTIME: 'Real-time dubbing',
}

/** Where a code stands right now, from the same rules the API checks. */
function promoState(p: PromoCode): { label: string; tone: string } {
  const now = Date.now()
  if (!p.active) return { label: 'Off', tone: '' }
  if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return { label: 'Expired', tone: '' }
  if (p.startsAt && new Date(p.startsAt).getTime() > now) return { label: 'Scheduled', tone: 'blue' }
  if (p.maxRedemptions != null && (p.used ?? 0) >= p.maxRedemptions) return { label: 'Used up', tone: 'amber' }
  return { label: 'Live', tone: 'green' }
}

/** Nobody can use it any more, so it may be deleted. */
const isOver = (label: string) => label === 'Expired' || label === 'Off' || label === 'Used up'

/** ISO → the value a datetime-local input wants, in local time. */
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null
}

export function PromoCodes() {
  const codes = useQuery((signal) => endpoints.promoCodes(signal))
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PromoCode | null>(null)
  const [viewing, setViewing] = useState<PromoCode | null>(null)
  const [deleting, setDeleting] = useState<PromoCode | null>(null)
  const { toast, toastError } = useToast()
  const remove = useMutation((id: string) => endpoints.deletePromoCode(id))
  async function confirmDelete() {
    if (!deleting) return
    try {
      await remove.mutate(deleting.id)
      toast(`${deleting.code} deleted`)
      setDeleting(null)
      codes.refetch()
    } catch (err) {
      toastError(err, 'Could not delete the code')
    }
  }

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = codes.data ?? []
    return q ? all.filter((p) => p.code.toLowerCase().includes(q) || (p.note ?? '').toLowerCase().includes(q)) : all
  }, [codes.data, search])

  if (isMissingRoute(codes.error)) {
    return <MissingRouteNote routes={['/v1/admin/promo-codes']} what="promo code" />
  }

  const totalGiven = (codes.data ?? []).reduce((s, p) => s + (p.discountGivenCents ?? 0), 0)

  return (
    <>
      <p className="page-intro">
        Percent-off codes (1–90%) for AI dubbing, real-time dubbing or both, and for private buyers, companies or both. A use is counted when the payment
        is granted. A code's text and percent never change once created; turn it off and create a new one instead.
        Discount given so far: <strong>{formatCents(totalGiven)}</strong>.
      </p>

      <div className="toolbar">
        <div className="search">
          <IconSearch />
          <input className="input" placeholder="Search code or note…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="spacer" />
        <button className="btn" onClick={codes.refetch} disabled={codes.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <IconPlus />
          New promo code
        </button>
      </div>

      {codes.error && <ErrorState error={codes.error} onRetry={codes.refetch} />}

      {codes.initialLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : (
        !codes.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Off</th>
                  <th>For</th>
                  <th>Uses</th>
                  <th>Valid</th>
                  <th>Discount given</th>
                  <th>State</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const state = promoState(p)
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="mono cell-user-name">{p.code}</span>
                        {p.note && <div className="cell-user-email">{p.note}</div>}
                      </td>
                      <td>{p.percentOff}%</td>
                      <td>
                        {PRODUCT_LABEL[p.product ?? 'ALL']}
                        <div className="cell-user-email">{SCOPE_LABEL[p.scope]}</div>
                      </td>
                      <td className="nowrap">
                        {formatNumber(p.used ?? 0)} / {p.maxRedemptions == null ? '∞' : formatNumber(p.maxRedemptions)}
                        <div className="cell-user-email">{p.perBuyerLimit} per buyer</div>
                      </td>
                      <td className="nowrap">
                        {p.startsAt || p.expiresAt ? (
                          <>
                            {p.startsAt ? formatDate(p.startsAt) : 'now'} → {p.expiresAt ? formatDate(p.expiresAt) : 'no end'}
                          </>
                        ) : (
                          <span className="text-faint">always</span>
                        )}
                      </td>
                      <td>{formatCents(p.discountGivenCents ?? 0)}</td>
                      <td>
                        <Badge tone={state.tone}>{state.label}</Badge>
                      </td>
                      <td className="actions nowrap">
                        <button className="btn btn-icon" title="Uses" onClick={() => setViewing(p)}>
                          <IconEye />
                        </button>
                        <button className="btn btn-icon" title="Edit" onClick={() => setEditing(p)}>
                          <IconEdit />
                        </button>
                        {/* A code people can still use is turned off first. */}
                        <button className="btn btn-icon danger" title={isOver(state.label) ? `Delete ${p.code}` : 'Still in use. Turn it off first, then delete it.'} aria-label={`Delete ${p.code}`} disabled={!isOver(state.label)} onClick={() => setDeleting(p)}>
                          <IconTrash />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!rows.length && (
              <EmptyState
                title={search ? 'No matches' : 'No promo codes yet'}
                message={search ? 'Try another search.' : 'Create a code like LAUNCH20 for a campaign.'}
              />
            )}
          </div>
        )
      )}

      {creating && (
        <CreatePromoModal
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            codes.refetch()
          }}
        />
      )}
      {editing && (
        <EditPromoModal
          promo={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            codes.refetch()
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.code}?`}
          destructive
          confirmLabel="Delete code"
          pending={remove.pending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
          message={<>The code and its list of {formatNumber(deleting.used ?? 0)} {deleting.used === 1 ? 'use' : 'uses'} are gone for good. Payments made with it stay as they are.</>}
        />
      )}
      {viewing && <PromoUsesModal promo={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

/* -------------------------------------------------------------------------- */

function CreatePromoModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast, toastError } = useToast()
  const [f, setF] = useState({
    code: '',
    percentOff: '20',
    scope: 'ALL' as PromoScope,
    product: 'ALL' as PromoProduct,
    maxRedemptions: '',
    perBuyerLimit: '1',
    startsAt: '',
    expiresAt: '',
    note: '',
  })
  const create = useMutation((input: CreatePromoInput) => endpoints.createPromoCode(input))

  const code = f.code.trim().toUpperCase()
  const codeOk = /^[A-Z0-9_-]{3,32}$/.test(code)
  const pct = Math.floor(Number(f.percentOff))
  const pctOk = pct >= 1 && pct <= 90

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!codeOk || !pctOk) return
    const input: CreatePromoInput = {
      code,
      percentOff: pct,
      scope: f.scope,
      product: f.product,
      perBuyerLimit: Math.max(1, Math.floor(Number(f.perBuyerLimit) || 1)),
    }
    if (f.maxRedemptions.trim()) input.maxRedemptions = Math.floor(Number(f.maxRedemptions))
    if (f.startsAt) input.startsAt = fromLocalInput(f.startsAt) ?? undefined
    if (f.expiresAt) input.expiresAt = fromLocalInput(f.expiresAt) ?? undefined
    if (f.note.trim()) input.note = f.note.trim()
    try {
      await create.mutate(input)
      toast(`${code} created: ${pct}% off`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not create the code')
    }
  }

  return (
    <Modal
      title="New promo code"
      subtitle="The code and its percent are permanent once created."
      onClose={create.pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={create.pending}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="create-promo-form" disabled={create.pending || !codeOk || !pctOk}>
            {create.pending && <span className="spinner" />}
            Create code
          </button>
        </>
      }
    >
      <form id="create-promo-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <Field label="Code" hint="3–32 letters, digits, - or _" error={f.code && !codeOk ? 'Use 3–32 letters, digits, - or _' : undefined}>
            <input className="input mono" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="LAUNCH20" />
          </Field>
          <Field label="Percent off" error={f.percentOff && !pctOk ? '1 to 90' : undefined}>
            <input className="input" type="number" min={1} max={90} required value={f.percentOff} onChange={(e) => setF({ ...f, percentOff: e.target.value })} />
          </Field>
          <Field label="Product" hint="What the discount works on">
            <select className="select" value={f.product} onChange={(e) => setF({ ...f, product: e.target.value as PromoProduct })}>
              {(Object.keys(PRODUCT_LABEL) as PromoProduct[]).map((p) => (
                <option key={p} value={p}>
                  {PRODUCT_LABEL[p]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Buyers">
            <select className="select" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value as PromoScope })}>
              {(Object.keys(SCOPE_LABEL) as PromoScope[]).map((s) => (
                <option key={s} value={s}>
                  {SCOPE_LABEL[s]} ({s})
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Total uses" hint="Empty = unlimited">
            <input className="input" type="number" min={1} value={f.maxRedemptions} onChange={(e) => setF({ ...f, maxRedemptions: e.target.value })} placeholder="∞" />
          </Field>
          <Field label="Uses per buyer" hint="A person, or a company">
            <input className="input" type="number" min={1} value={f.perBuyerLimit} onChange={(e) => setF({ ...f, perBuyerLimit: e.target.value })} />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Starts" hint="Empty = now">
            <input className="input" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
          </Field>
          <Field label="Expires" hint="Empty = never">
            <input className="input" type="datetime-local" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} />
          </Field>
        </div>
        <Field label="Note" hint="Staff only, e.g. the campaign">
          <input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="New Year campaign, Instagram" />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */

function EditPromoModal({ promo, onClose, onDone }: { promo: PromoCode; onClose: () => void; onDone: () => void }) {
  const { toast, toastError } = useToast()
  const [f, setF] = useState({
    active: promo.active,
    maxRedemptions: promo.maxRedemptions == null ? '' : String(promo.maxRedemptions),
    perBuyerLimit: String(promo.perBuyerLimit),
    startsAt: toLocalInput(promo.startsAt),
    expiresAt: toLocalInput(promo.expiresAt),
    note: promo.note ?? '',
  })
  const save = useMutation((input: UpdatePromoInput) => endpoints.updatePromoCode(promo.id, input))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const patch: UpdatePromoInput = {}
    if (f.active !== promo.active) patch.active = f.active
    const max = f.maxRedemptions.trim() ? Math.floor(Number(f.maxRedemptions)) : null
    if (max !== promo.maxRedemptions) patch.maxRedemptions = max
    const per = Math.max(1, Math.floor(Number(f.perBuyerLimit) || 1))
    if (per !== promo.perBuyerLimit) patch.perBuyerLimit = per
    if (f.startsAt !== toLocalInput(promo.startsAt)) patch.startsAt = fromLocalInput(f.startsAt)
    if (f.expiresAt !== toLocalInput(promo.expiresAt)) patch.expiresAt = fromLocalInput(f.expiresAt)
    if (f.note.trim() !== (promo.note ?? '')) patch.note = f.note.trim()

    if (!Object.keys(patch).length) {
      onClose()
      return
    }
    try {
      await save.mutate(patch)
      toast(`${promo.code} saved`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not save the code')
    }
  }

  return (
    <Modal
      title={`Edit ${promo.code}`}
      subtitle={`${promo.percentOff}% off · ${PRODUCT_LABEL[promo.product ?? 'ALL']} · ${SCOPE_LABEL[promo.scope]}. These never change.`}
      onClose={save.pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={save.pending}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="edit-promo-form" disabled={save.pending}>
            {save.pending && <span className="spinner" />}
            Save
          </button>
        </>
      }
    >
      <form id="edit-promo-form" onSubmit={onSubmit}>
        <label className="check" style={{ marginBottom: 12 }}>
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          Active. Off means nobody can use it any more.
        </label>
        <div className="form-grid">
          <Field label="Total uses" hint={`Used ${promo.used ?? 0} times · empty = unlimited`}>
            <input className="input" type="number" min={1} value={f.maxRedemptions} onChange={(e) => setF({ ...f, maxRedemptions: e.target.value })} placeholder="∞" />
          </Field>
          <Field label="Uses per buyer">
            <input className="input" type="number" min={1} value={f.perBuyerLimit} onChange={(e) => setF({ ...f, perBuyerLimit: e.target.value })} />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Starts" hint="Empty = now">
            <input className="input" type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
          </Field>
          <Field label="Expires" hint="Empty = never">
            <input className="input" type="datetime-local" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} />
          </Field>
        </div>
        <Field label="Note">
          <input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */

/** buyerKey "user:42" → user link; "org:<id>" → company link. */
function BuyerLink({ buyerKey }: { buyerKey: string }) {
  const [kind, id] = buyerKey.split(':', 2)
  if (kind === 'user' && id) return <Link to={`/users/${id}`}>User #{id}</Link>
  if (kind === 'org' && id) return <Link to={`/companies/${id}`}>Company</Link>
  return <span className="mono">{buyerKey}</span>
}

function PromoUsesModal({ promo, onClose }: { promo: PromoCode; onClose: () => void }) {
  const detail = useQuery((signal) => endpoints.promoCode(promo.id, signal), [promo.id])
  const uses = detail.data?.redemptions ?? []

  return (
    <Modal
      wide
      title={`${promo.code} · ${promo.percentOff}% off`}
      subtitle={`Created ${formatDateTime(promo.createdAt)} · latest 200 uses`}
      onClose={onClose}
      footer={
        <button className="btn" onClick={onClose}>
          Close
        </button>
      }
    >
      {detail.error && <ErrorState error={detail.error} onRetry={detail.refetch} />}
      {detail.initialLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : (
        !detail.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Buyer</th>
                  <th>Order</th>
                  <th>Discount</th>
                </tr>
              </thead>
              <tbody>
                {uses.map((r) => (
                  <tr key={r.id}>
                    <td className="nowrap" title={formatDateTime(r.createdAt)}>
                      {relativeTime(r.createdAt)}
                    </td>
                    <td>
                      <BuyerLink buyerKey={r.buyerKey} />
                    </td>
                    <td className="mono">{r.orderRef}</td>
                    <td>{formatCents(r.discountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!uses.length && <EmptyState title="Not used yet" />}
          </div>
        )
      )}
    </Modal>
  )
}
