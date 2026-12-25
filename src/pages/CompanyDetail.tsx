import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatCents, formatDateTime, formatNumber, relativeTime } from '../lib/format'
import { agreedHoursHint,
  MEMBER_STATUS_TONE,
  ORG_STATUS_TONE,
  POOL_REASON_LABEL,
  formatHourly,
  formatMargin,
  formatPricePerMinute,
  secondsToTokens,
  signedTokens,
  tokensFrom,
  generatePassword,
  formatVideoPrice,
  productsOf,
  PRODUCT_LABEL,
} from '../lib/b2b'
import { PurchaseRequests } from '../components/PurchaseRequests'
import { DealPicker, ProductBadges } from '../components/DealPicker'
import type { OrgDetail, OrgMemberRow, OrgProduct, UpdateOrgInput } from '../lib/types'
import { usePermissions } from '../auth/permissions'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { AdjustDialog } from '../components/B2bDialogs'
import { Badge, EmptyState, ErrorState, Field, InfoNote, TableSkeleton } from '../components/ui'
import { IconBack, IconCoin, IconEdit, IconEye, IconEyeOff, IconKey, IconMail, IconRefresh, IconTrash } from '../components/icons'
import { OrdersTab } from './Companies'

export function CompanyDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { toast, toastError } = useToast()
  const { requireSuperAdmin } = usePermissions()

  const org = useQuery((signal) => endpoints.org(id, signal), [id])
  const [editing, setEditing] = useState(false)
  const [adjusting, setAdjusting] = useState<{ userId: number | null } | null>(null)
  const [confirm, setConfirm] = useState<'suspend' | 'resume' | 'delete' | null>(null)
  const [typedName, setTypedName] = useState('')
  const [memberAction, setMemberAction] = useState<{ kind: 'invite' | 'reset'; member: OrgMemberRow } | null>(null)

  const setStatus = useMutation((kind: 'suspend' | 'resume') =>
    kind === 'suspend' ? endpoints.suspendOrg(id) : endpoints.resumeOrg(id),
  )
  const remove = useMutation(() => endpoints.deleteOrg(id))
  const memberCall = useMutation((kind: 'invite' | 'reset', userId: number) =>
    kind === 'invite' ? endpoints.orgMemberResendInvite(id, userId) : endpoints.orgMemberResetPassword(id, userId),
  )

  if (isMissingRoute(org.error) && !org.data) {
    return (
      <>
        <BackLink />
        <InfoNote tone="warn" title="Company not found">
          {org.error?.message}
        </InfoNote>
      </>
    )
  }
  if (org.error && !org.data) {
    return (
      <>
        <BackLink />
        <ErrorState error={org.error} onRetry={org.refetch} />
      </>
    )
  }
  if (!org.data) {
    return (
      <>
        <BackLink />
        <TableSkeleton rows={6} cols={4} />
      </>
    )
  }

  const d: OrgDetail = org.data
  const tokensLeft = tokensFrom(d, 'tokensLeft', 'secondsLeft')
  const pool = tokensFrom(d, 'poolTokens', 'poolSeconds')
  const products = productsOf(d)
  const live = products.includes('REALTIME')
  const dub = products.includes('AI_DUBBING')
  const used30 = tokensFrom(d.last30Days, 'usedTokens', 'usedSeconds')
  const maxPerOrder = tokensFrom(d.effective, 'maxPoolTokensPerOrder', 'maxPoolSecondsPerOrder')

  async function runConfirm() {
    try {
      if (confirm === 'delete') {
        const r = await remove.mutate()
        const kept = r?.privateAccountsKept ?? 0
        toast(`${d.name} and its data are deleted: ${r?.accountsDeleted ?? 0} accounts.${kept ? ` ${kept} private ${kept === 1 ? 'account stays, it was' : 'accounts stay, they were'} opened before the company.` : ''}`)
        navigate('/companies')
        return
      }
      if (confirm) {
        await setStatus.mutate(confirm)
        toast(confirm === 'suspend' ? `${d.name} suspended` : `${d.name} resumed`)
      }
      setConfirm(null)
      org.refetch()
    } catch (err) {
      toastError(err, 'The action failed')
    }
  }

  async function runMemberAction() {
    if (!memberAction) return
    try {
      await memberCall.mutate(memberAction.kind, memberAction.member.userId)
      toast(
        memberAction.kind === 'invite'
          ? `Invite sent again to ${memberAction.member.email}`
          : `Set-password link sent to ${memberAction.member.email}. Their sessions were signed out`,
      )
      setMemberAction(null)
    } catch (err) {
      toastError(err, 'Could not send the email')
    }
  }

  return (
    <>
      <BackLink />

      <div className="detail-head">
        <div className="avatar lg">{d.name.slice(0, 2).toUpperCase()}</div>
        <div>
          <h2>{d.name}</h2>
          <div className="sub">
            {[d.legalName, d.taxId && `STIR ${d.taxId}`, d.country].filter(Boolean).join(' · ')} · created{' '}
            {relativeTime(d.createdAt)}
          </div>
        </div>
        <div className="spacer" />
        <ProductBadges products={products} />
        <Badge tone={ORG_STATUS_TONE[d.status]}>{d.status}</Badge>
        <button className="btn" onClick={org.refetch} disabled={org.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn" onClick={() => setEditing(true)} disabled={!!d.deletedAt}>
          <IconEdit />
          Edit agreement
        </button>
        <button className="btn" onClick={() => setAdjusting({ userId: null })} disabled={!!d.deletedAt}>
          <IconCoin />
          Adjust tokens
        </button>
        {d.status === 'SUSPENDED' ? (
          <button className="btn" onClick={() => setConfirm('resume')} disabled={!!d.deletedAt}>
            Resume
          </button>
        ) : (
          <button className="btn" onClick={() => setConfirm('suspend')}>
            Suspend
          </button>
        )}
        <button
          className="btn btn-danger"
          disabled={!!d.deletedAt}
          onClick={() => {
            if (requireSuperAdmin('deleting companies')) {
              setTypedName('')
              setConfirm('delete')
            }
          }}
        >
          <IconTrash />
          Delete
        </button>
      </div>

      {d.deletedAt && (
        <InfoNote tone="warn" title={`Deleted ${formatDateTime(d.deletedAt)}`}>
          This company is deleted.
        </InfoNote>
      )}
      {d.status === 'SUSPENDED' && !d.deletedAt && (
        <InfoNote tone="warn" title="Suspended">
          Employees cannot start real-time sessions and the company panel is read-only until resumed.
        </InfoNote>
      )}

      <PurchaseRequests orgId={d.id} onChanged={org.refetch} />

      <div className="stat-grid section">
        {dub && (
          <MiniStat label="AI dubbing tokens left" value={formatNumber(d.dubbingTokensLeft ?? d.dubbingPoolTokens)} hint={`${formatNumber(Math.floor((d.dubbingTokensLeft ?? d.dubbingPoolTokens ?? 0) / 10))} minutes of video; ${formatNumber(d.dubbingPoolTokens)} not given to anyone yet`} />
        )}
        {live && (
          <MiniStat label="Real-time tokens left" value={formatNumber(tokensLeft)} hint={`${formatNumber(Math.floor((tokensLeft ?? 0) / 10))} minutes; ${formatNumber(pool)} not given to anyone yet`} />
        )}
        <MiniStat label="Seats" value={`${d.seatsUsed} / ${d.seats}`} hint="Invited + active employees" />
        <MiniStat label="Paid lifetime" value={formatCents(d.paidLifetimeCents)} hint={`${formatNumber(tokensFrom(d, 'tokensSoldLifetime', 'secondsSoldLifetime'))} tokens sold`} />
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Last 30 days</h2>
          <div className="spacer" />
          {live && <Badge tone={d.last30Days.margin < 0.5 ? 'amber' : 'green'}>real-time margin {formatMargin(d.last30Days.margin)}</Badge>}
        </div>
        <div className="prop-grid">
          {dub && d.dubbingLast30Days && (
            <>
              <Prop label="AI dubbing used">
                {formatNumber(d.dubbingLast30Days.usedTokens)} tokens in {formatNumber(d.dubbingLast30Days.dubs)} dubs
              </Prop>
              <Prop label="AI dubbing value at their price">{formatCents(d.dubbingLast30Days.valueAtPriceCents)}</Prop>
            </>
          )}
          {live ? (
            <>
              <Prop label="Real-time used">{formatNumber(used30)} tokens</Prop>
              <Prop label="Real-time sessions">{formatNumber(d.last30Days.sessions)}</Prop>
              <Prop label="Real-time cost to us">{formatCents(d.last30Days.costCents)}</Prop>
              <Prop label="Real-time value at their price">{formatCents(d.last30Days.valueAtPriceCents)}</Prop>
            </>
          ) : (
            <Prop label="Free real-time test">
              {d.realtimeTestTokensLeft ? `${formatNumber(d.realtimeTestTokensLeft)} of 30 tokens left` : 'Used. It is given once.'}
            </Prop>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Agreement</h2>
        </div>
        <div className="prop-grid">
          <Prop label="Deal">
            <ProductBadges products={products} />
          </Prop>
          <Prop label="AI dubbing price">{dub ? formatVideoPrice(d.dubbingPricePerMinuteCents) : 'Not in the deal'}</Prop>
          <Prop label="Real-time price">
            {live ? (
              <>
                <span title={formatPricePerMinute(d.effective.pricePerMinuteCents)}>{formatHourly(d.effective.pricePerMinuteCents)}</span>{' '}
                {d.pricePerMinuteCents == null && <Badge>default</Badge>}
              </>
            ) : (
              'Not in the deal'
            )}
          </Prop>
          {dub && (
            <Prop label="AI dubbing: smallest purchase">
              {minHours(d.dubbingAgreedHoursPerMonth)}
            </Prop>
          )}
          {live && (
            <Prop label="Real-time: smallest purchase">
              {minHours(d.agreedHoursPerMonth)}
            </Prop>
          )}
          <Prop label="Max tokens per order">
            {formatNumber(d.maxTokensPerOrder ?? maxPerOrder)} {d.maxTokensPerOrder == null && <Badge>default</Badge>}
          </Prop>
          <Prop label="Payment methods">
            {[d.allowCard && 'Card', d.allowBankTransfer && 'Bank transfer'].filter(Boolean).join(', ') || 'None'}
          </Prop>
          <Prop label="Billing email">{d.billingEmail || '—'}</Prop>
          <Prop label="Low balance alert">{formatNumber(tokensFrom(d, 'lowBalanceAlertTokens', 'lowBalanceAlertSeconds'))} tokens</Prop>
          <Prop label="Weekly report">{d.weeklyReport ? 'On' : 'Off'}</Prop>
          <Prop label="Internal note (staff only)">{d.internalNote || '—'}</Prop>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Employees · {d.members.length}</h2>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Status</th>
                <th>Department</th>
                {dub && <th>AI dubbing</th>}
                {live && <th>Real-time</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {d.members.map((m) => (
                <tr key={m.userId}>
                  <td>
                    <Link to={`/users/${m.userId}`} className="cell-user-name">
                      {m.name || m.email}
                    </Link>
                    <div className="cell-user-email">{m.email}</div>
                  </td>
                  <td>{m.role === 'OWNER' ? <Badge tone="violet">Owner</Badge> : 'Employee'}</td>
                  <td>
                    <Badge tone={MEMBER_STATUS_TONE[m.status]}>{m.status}</Badge>
                  </td>
                  <td>{m.department || '—'}</td>
                  {dub && (
                    <td title={m.role === 'OWNER' ? 'The company account dubs from the company balance' : undefined}>
                      {m.role === 'OWNER' ? <span className="text-muted">Company balance</span> : formatNumber(m.dubbingTokens)}
                    </td>
                  )}
                  {live && <td>{formatNumber(tokensFrom(m, 'realtimeTokens', 'realtimeSeconds'))}</td>}
                  <td className="actions nowrap">
                    {m.status !== 'DEACTIVATED' && !d.deletedAt && (
                      <button className="btn btn-icon" title="Adjust this employee's tokens" onClick={() => setAdjusting({ userId: m.userId })}>
                        <IconCoin />
                      </button>
                    )}
                    {m.status === 'INVITED' && (
                      <button className="btn btn-icon" title="Resend invite" onClick={() => setMemberAction({ kind: 'invite', member: m })}>
                        <IconMail />
                      </button>
                    )}
                    {m.status === 'ACTIVE' && (
                      <button className="btn btn-icon" title="Email a set-password link" onClick={() => setMemberAction({ kind: 'reset', member: m })}>
                        <IconKey />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.members.length && <EmptyState title="No employees yet" message="The owner adds employees from the company panel." />}
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Orders</h2>
        </div>
        <OrdersTab orgId={d.id} onChanged={org.refetch} />
      </div>

      <div className="section">
        <div className="section-head">
          <h2>Company balance history</h2>
          <span className="text-faint" style={{ fontSize: 12.5 }}>latest 20</span>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>What</th>
                <th>Balance</th>
                <th>Change</th>
                <th>Balance after</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {d.poolHistory.map((p) => {
                // Pool rows are not converted by the API: delta and balance are seconds.
                const delta = Math.sign(p.delta) * secondsToTokens(Math.abs(p.delta))
                return (
                  <tr key={p.id}>
                    <td className="nowrap" title={formatDateTime(p.createdAt)}>
                      {relativeTime(p.createdAt)}
                    </td>
                    <td>{POOL_REASON_LABEL[p.reason] ?? p.reason}</td>
                    <td>{p.wallet === 'DUB' ? 'AI dubbing' : 'Real-time'}</td>
                    <td className={delta < 0 ? 'text-warn' : ''}>{signedTokens(delta)}</td>
                    <td>{formatNumber(secondsToTokens(p.balance))}</td>
                    <td className="text-muted">{p.note || '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!d.poolHistory.length && <EmptyState title="No balance movements yet" />}
        </div>
      </div>

      {editing && (
        <EditAgreementModal
          org={d}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false)
            org.refetch()
          }}
        />
      )}

      {adjusting && (
        <AdjustDialog
          orgId={d.id}
          orgName={d.name}
          members={d.members}
          products={products}
          initialUserId={adjusting.userId}
          onClose={() => setAdjusting(null)}
          onDone={() => {
            setAdjusting(null)
            org.refetch()
          }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm === 'delete' ? `Delete ${d.name}?` : confirm === 'suspend' ? `Suspend ${d.name}?` : `Resume ${d.name}?`
          }
          destructive={confirm !== 'resume'}
          confirmLabel={confirm === 'delete' ? 'Delete company' : confirm === 'suspend' ? 'Suspend' : 'Resume'}
          pending={setStatus.pending || remove.pending}
          disabled={confirm === 'delete' && typedName.trim() !== d.name.trim()}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void runConfirm()}
          message={
            confirm === 'delete' ? (
              <>
                <p style={{ marginTop: 0 }}>
                  <strong style={{ color: 'var(--text)' }}>This cannot be undone.</strong> Deleted for good: the owner and
                  employee accounts ({formatNumber(d.members.length)}), their dubs and files, the deal, requests and activity.
                </p>
                {(tokensLeft ?? 0) > 0 && (
                  <p><strong style={{ color: 'var(--text)' }}>The company still has unused tokens.</strong> They are deleted too.</p>
                )}
                <p>
                  Payments stay as records without names, for your accounting. A person who had a private TH-Labs account
                  before joining keeps that account.
                </p>
                <label className="field">
                  <span>Type <strong style={{ color: 'var(--text)' }}>{d.name}</strong> to confirm</span>
                  <input className="input" autoComplete="off" value={typedName} onChange={(e) => setTypedName(e.target.value)} />
                </label>
              </>
            ) : confirm === 'suspend' ? (
              <>Employees cannot start sessions and the company panel becomes read-only. Balances are kept.</>
            ) : (
              <>Employees can start sessions again and the company panel becomes editable.</>
            )
          }
        />
      )}

      {memberAction && (
        <ConfirmDialog
          title={memberAction.kind === 'invite' ? 'Resend the invite?' : 'Send a set-password link?'}
          confirmLabel="Send email"
          pending={memberCall.pending}
          onCancel={() => setMemberAction(null)}
          onConfirm={() => void runMemberAction()}
          message={
            memberAction.kind === 'invite' ? (
              <>
                <strong style={{ color: 'var(--text)' }}>{memberAction.member.email}</strong> gets a fresh invite link to
                set their password.
              </>
            ) : (
              <>
                <strong style={{ color: 'var(--text)' }}>{memberAction.member.email}</strong> is signed out everywhere
                and emailed a link to set a new password. Staff never sees the password.
              </>
            )
          }
        />
      )}
    </>
  )
}

function BackLink() {
  return (
    <Link to="/companies" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
      <IconBack />
      All companies
    </Link>
  )
}

function MiniStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-top">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="prop">
      <div className="prop-key">{label}</div>
      <div className="prop-val">{children}</div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Edit the agreement                                                          */
/* -------------------------------------------------------------------------- */

/** The agreed hours, and whether the company bought its minimum in the last 30 days. */
const minHours = (agreed?: number | null) => (agreed == null ? 'Any amount' : `${formatNumber(agreed)} hours`)

function EditAgreementModal({ org, onClose, onDone }: { org: OrgDetail; onClose: () => void; onDone: () => void }) {
  const { toast, toastError } = useToast()
  const [f, setF] = useState({
    name: org.name,
    legalName: org.legalName ?? '',
    taxId: org.taxId ?? '',
    billingEmail: org.billingEmail ?? '',
    price: org.pricePerMinuteCents == null ? '' : String(org.pricePerMinuteCents),
    dubPrice: org.dubbingPricePerMinuteCents == null ? '' : String(org.dubbingPricePerMinuteCents),
    hours: org.agreedHoursPerMonth == null ? '' : String(org.agreedHoursPerMonth),
    dubHours: org.dubbingAgreedHoursPerMonth == null ? '' : String(org.dubbingAgreedHoursPerMonth),
    seats: String(org.seats),
    maxTokens: org.maxTokensPerOrder == null ? '' : String(org.maxTokensPerOrder),
    allowCard: org.allowCard,
    allowBankTransfer: org.allowBankTransfer,
    note: org.internalNote ?? '',
  })
  const had = productsOf(org)
  const [products, setProducts] = useState<OrgProduct[]>(had)
  const live = products.includes('REALTIME')
  const dub = products.includes('AI_DUBBING')
  const removed = had.filter((p) => !products.includes(p))
  const save = useMutation((input: UpdateOrgInput) => endpoints.updateOrg(org.id, input))
  const { isSuperAdmin } = usePermissions()
  // The company signs in to its business panel with the owner's account.
  const owner = org.members.find((m) => m.role === 'OWNER')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const setPw = useMutation((pw: string) => endpoints.updateUser(owner!.userId, { password: pw }))
  const pending = save.pending || setPw.pending

  /** ADMIN sets the first price of a product; after that only a super admin. */
  const canPrice = (p: OrgProduct) => isSuperAdmin || !had.includes(p)

  /** Agreed hours: anyone may set them once; after that only a super admin. */
  const canHours = (now: number | null | undefined) => isSuperAdmin || now == null

  /** "" means back to the global default (null), so it is a real change too. */
  const nullableInt = (v: string): number | null => (v.trim() ? Math.floor(Number(v)) : null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const patch: UpdateOrgInput = {}
    if (f.name.trim() !== org.name) patch.name = f.name.trim()
    if (f.legalName.trim() !== (org.legalName ?? '')) patch.legalName = f.legalName.trim()
    if (f.taxId.trim() !== (org.taxId ?? '')) patch.taxId = f.taxId.trim()
    if (f.billingEmail.trim() !== (org.billingEmail ?? '')) patch.billingEmail = f.billingEmail.trim()
    // A new product comes with its first price (ADMIN may do that). Changing a
    // price that is set, or removing a product, is for a super admin.
    if (products.length !== had.length || removed.length) patch.products = products
    if (live && canPrice('REALTIME') && nullableInt(f.price) !== org.pricePerMinuteCents) patch.pricePerMinuteCents = nullableInt(f.price)
    if (dub && canPrice('AI_DUBBING')) {
      const cents = nullableInt(f.dubPrice)
      if (!cents || cents < 1) {
        toastError(new Error('Set the AI dubbing price per minute of video.'))
        return
      }
      if (cents !== org.dubbingPricePerMinuteCents) patch.dubbingPricePerMinuteCents = cents
    }
    if (live && !had.includes('REALTIME') && !patch.pricePerMinuteCents) {
      toastError(new Error('Set the real-time price per minute.'))
      return
    }
    if (live && canHours(org.agreedHoursPerMonth) && nullableInt(f.hours) !== (org.agreedHoursPerMonth ?? null)) patch.agreedHoursPerMonth = nullableInt(f.hours)
    if (dub && canHours(org.dubbingAgreedHoursPerMonth) && nullableInt(f.dubHours) !== (org.dubbingAgreedHoursPerMonth ?? null)) patch.dubbingAgreedHoursPerMonth = nullableInt(f.dubHours)
    if (Number(f.seats) !== org.seats) patch.seats = Math.floor(Number(f.seats))
    if (nullableInt(f.maxTokens) !== org.maxTokensPerOrder) patch.maxTokensPerOrder = nullableInt(f.maxTokens)
    if (f.allowCard !== org.allowCard) patch.allowCard = f.allowCard
    if (f.allowBankTransfer !== org.allowBankTransfer) patch.allowBankTransfer = f.allowBankTransfer
    if (f.note.trim() !== (org.internalNote ?? '')) patch.internalNote = f.note.trim()

    if (password && password.length < 8) {
      toastError(new Error('The password needs at least 8 characters.'))
      return
    }
    if (!Object.keys(patch).length && !password) {
      onClose()
      return
    }
    try {
      if (Object.keys(patch).length) await save.mutate(patch)
      if (password && owner) await setPw.mutate(password)
      toast(password ? 'Saved. The owner password was changed' : 'Agreement saved')
      onDone()
    } catch (err) {
      toastError(err, 'Could not save the agreement')
    }
  }

  const price = f.price.trim() ? Number(f.price) : null

  return (
    <Modal
      wide
      title={`Edit ${org.name}`}
      subtitle="An admin can add a product with its first price. Only a super admin can change a price, change agreed hours or remove a product."
      onClose={pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="edit-org-form" disabled={pending}>
            {pending && <span className="spinner" />}
            Save agreement
          </button>
        </>
      }
    >
      <form id="edit-org-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <Field label="Name">
            <input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Legal name">
            <input className="input" value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} />
          </Field>
          <Field label="Tax id (STIR)">
            <input className="input" value={f.taxId} onChange={(e) => setF({ ...f, taxId: e.target.value })} />
          </Field>
          <Field label="Billing email">
            <input className="input" type="email" value={f.billingEmail} onChange={(e) => setF({ ...f, billingEmail: e.target.value })} />
          </Field>
        </div>
        <h3 style={{ margin: '14px 0 8px' }}>What is the deal for?</h3>
        <DealPicker value={products} onChange={setProducts} locked={isSuperAdmin ? undefined : had} />
        {removed.length > 0 && (
          <InfoNote tone="warn" title={`This removes ${removed.map((p) => PRODUCT_LABEL[p]).join(' and ')} and deletes its price`}>
            The company can no longer buy it and sees “Contact us” instead. Tokens it already has stay on the account.
          </InfoNote>
        )}
        <div className="form-grid">
          {dub && (
            <Field
              label="AI dubbing price, cents per minute of video"
              hint={`${formatVideoPrice(nullableInt(f.dubPrice))}${canPrice('AI_DUBBING') ? '' : '. Super admin only.'}`}
            >
              <input className="input" type="number" min={1} value={f.dubPrice} disabled={!canPrice('AI_DUBBING')} onChange={(e) => setF({ ...f, dubPrice: e.target.value })} placeholder="15" />
            </Field>
          )}
          {dub && <Field label="AI dubbing: agreed hours" hint={agreedHoursHint(Number(f.dubHours) || null, nullableInt(f.dubPrice)) + (canHours(org.dubbingAgreedHoursPerMonth) ? '' : ' Super admin only.')}>
              <input className="input" type="number" min={1} max={10000} step={1} value={f.dubHours} disabled={!canHours(org.dubbingAgreedHoursPerMonth)} onChange={(e) => setF({ ...f, dubHours: e.target.value })} placeholder="150" />
            </Field>}
          <Field label="Seats" hint={`${org.seatsUsed} in use: cannot go lower`}>
            <input className="input" type="number" min={Math.max(1, org.seatsUsed)} value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} />
          </Field>
          {live && <Field
            label="Real-time price, cents per minute"
            hint={
              !canPrice('REALTIME')
                ? `${formatHourly(org.effective.pricePerMinuteCents)}. Super admin only.`
                : price != null
                  ? `${formatHourly(price)}. Applies to the company's next purchases.`
                  : had.includes('REALTIME') ? 'Empty = global default' : 'Required for a new product'
            }
          >
            <input
              className="input"
              type="number"
              min={1}
              value={f.price}
              disabled={!canPrice('REALTIME')}
              onChange={(e) => setF({ ...f, price: e.target.value })}
              placeholder={had.includes('REALTIME') ? 'default' : '25'}
            />
          </Field>}
          {live && <Field label="Real-time: agreed hours" hint={agreedHoursHint(Number(f.hours) || null, price ?? org.effective.pricePerMinuteCents) + (canHours(org.agreedHoursPerMonth) ? '' : ' Super admin only.')}>
              <input className="input" type="number" min={1} max={10000} step={1} value={f.hours} disabled={!canHours(org.agreedHoursPerMonth)} onChange={(e) => setF({ ...f, hours: e.target.value })} placeholder="150" />
            </Field>}
          <Field label="Max tokens per order" hint="Empty = global default">
            <input className="input" type="number" min={1} value={f.maxTokens} onChange={(e) => setF({ ...f, maxTokens: e.target.value })} placeholder="default" />
          </Field>
        </div>
        <div style={{ display: 'flex', gap: 18, margin: '4px 0 12px' }}>
          <label className="check">
            <input type="checkbox" checked={f.allowCard} onChange={(e) => setF({ ...f, allowCard: e.target.checked })} />
            Allow card payment
          </label>
          <label className="check">
            <input type="checkbox" checked={f.allowBankTransfer} onChange={(e) => setF({ ...f, allowBankTransfer: e.target.checked })} />
            Allow bank transfer
          </label>
        </div>
        <Field label="Internal note" hint="Staff only.">
          <input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </Field>
        {isSuperAdmin && owner && (
          <Field
            label="New company password"
            hint={`Sets the password ${owner.email} signs in with. Empty = unchanged. Super admin only.`}
            error={password && password.length < 8 ? 'At least 8 characters' : undefined}
          >
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input mono"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="unchanged"
              />
              <button type="button" className="btn btn-icon" title={showPassword ? 'Hide' : 'Show'} onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? <IconEyeOff /> : <IconEye />}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPassword(generatePassword())
                  setShowPassword(true)
                }}
              >
                <IconKey />
                Generate
              </button>
            </div>
          </Field>
        )}
      </form>
    </Modal>
  )
}
