import { useState, type FormEvent } from 'react'
import { endpoints } from '../lib/api'
import { useMutation } from '../lib/useApi'
import { formatCents, formatNumber } from '../lib/format'
import { PRODUCT_LABEL, signedTokens, tokensFrom } from '../lib/b2b'
import type { OrgMemberRow, OrgOrderSummary, OrgProduct } from '../lib/types'
import { ADMIN_ADJUST_LIMIT_TOKENS } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { Modal } from './Modal'
import { useToast } from './Toast'
import { Field, InfoNote } from './ui'

/* -------------------------------------------------------------------------- */
/* Mark a bank transfer paid                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Grants every line of the order exactly once, so the bank reference is
 * required: it is the only proof the money arrived, and the activity log keeps it.
 */
export function MarkPaidDialog({
  order,
  orgName,
  onClose,
  onDone,
}: {
  order: OrgOrderSummary
  orgName: string
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [ref, setRef] = useState('')
  const mark = useMutation((bankReference: string) => endpoints.markOrderPaid(order.id, bankReference))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!ref.trim()) return
    try {
      const r = await mark.mutate(ref.trim())
      toast(
        r?.outcome === 'duplicate'
          ? `${order.label} was already paid. Nothing was granted twice`
          : `${order.label} marked as paid. Tokens granted`,
      )
      onDone()
    } catch (err) {
      toastError(err, 'Could not mark the order as paid')
    }
  }

  return (
    <Modal
      title={`Mark ${order.label} as paid?`}
      subtitle={`${orgName} · ${formatCents(order.amountCents)}`}
      onClose={mark.pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={mark.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="submit"
            form="mark-paid-form"
            disabled={mark.pending || !ref.trim()}
          >
            {mark.pending && <span className="spinner" />}
            Confirm payment arrived
          </button>
        </>
      }
    >
      <form id="mark-paid-form" onSubmit={onSubmit}>
        <p className="text-muted" style={{ marginTop: 0, fontSize: 13.5 }}>
          Do this only after the money shows in the bank account. The order's{' '}
          {formatNumber(tokensFrom(order, 'totalTokens', 'totalSeconds'))} tokens are granted
          immediately and cannot be granted twice.
        </p>
        <Field label="Bank payment reference" hint="As it appears on the bank statement.">
          <input
            className="input mono"
            placeholder="PP-2026-11-30-0042"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            required
          />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Refund (SUPERADMIN)                                                         */
/* -------------------------------------------------------------------------- */

export function RefundDialog({
  order,
  orgName,
  onClose,
  onDone,
}: {
  order: OrgOrderSummary
  orgName: string
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [reason, setReason] = useState('')
  const refund = useMutation((r: string) => endpoints.refundOrder(order.id, r))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!reason.trim()) return
    try {
      await refund.mutate(reason.trim())
      toast(`${order.label} refunded. Tokens taken back`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not refund the order')
    }
  }

  return (
    <Modal
      title={`Refund ${order.label}?`}
      subtitle={`${orgName} · ${formatCents(order.amountCents)}`}
      onClose={refund.pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={refund.pending}>
            Cancel
          </button>
          <button
            className="btn btn-danger"
            type="submit"
            form="refund-form"
            disabled={refund.pending || !reason.trim()}
          >
            {refund.pending && <span className="spinner" />}
            Refund order
          </button>
        </>
      }
    >
      <form id="refund-form" onSubmit={onSubmit}>
        <InfoNote tone="warn" title="This only takes the tokens back">
          The API removes the order's tokens (never below zero; spent tokens are flagged). The
          money itself has to be returned in the bank or payment provider by hand.
        </InfoNote>
        <Field label="Reason" hint="Saved in the ledger and the activity log.">
          <input
            className="input"
            placeholder="Customer cancelled the contract"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Adjust tokens: pool or one employee                                         */
/* -------------------------------------------------------------------------- */

export function AdjustDialog({
  orgId,
  orgName,
  members,
  products,
  initialUserId = null,
  onClose,
  onDone,
}: {
  orgId: string
  orgName: string
  members: OrgMemberRow[]
  products: OrgProduct[]
  /** Preselect an employee; null = the company pool. */
  initialUserId?: number | null
  onClose: () => void
  onDone: () => void
}) {
  const { isSuperAdmin } = useAuth()
  const { toast, toastError } = useToast()
  // Every balance that can be corrected, as "dub:pool" or "realtime:42".
  const targets = products.flatMap((product) => {
    const wallet = product === 'AI_DUBBING' ? ('dub' as const) : ('realtime' as const)
    return [
      { key: `${wallet}:pool`, wallet, userId: null, label: `${PRODUCT_LABEL[product]} · company balance (not given to anyone)`, short: `${PRODUCT_LABEL[product]}, company balance` },
      ...members
        // The company account dubs straight from the company balance.
        .filter((m) => m.status !== 'DEACTIVATED' && (wallet === 'realtime' || m.role !== 'OWNER'))
        .map((m) => ({
          key: `${wallet}:${m.userId}`,
          wallet,
          userId: m.userId,
          label: `${PRODUCT_LABEL[product]} · ${m.name || m.email} · ${m.email} · ${formatNumber(wallet === 'dub' ? m.dubbingTokens : tokensFrom(m, 'realtimeTokens', 'realtimeSeconds'))} tokens`,
          short: `${m.email}, ${PRODUCT_LABEL[product]}`,
        })),
    ]
  })
  const [targetKey, setTarget] = useState<string>(
    () => targets.find((x) => x.userId === initialUserId)?.key ?? targets[0]?.key ?? '',
  )
  const target = targets.find((x) => x.key === targetKey)
  const [direction, setDirection] = useState<'add' | 'remove'>('add')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const tokens = Math.floor(Number(amount) || 0)

  const adjust = useMutation(() =>
    endpoints.adjustOrg(orgId, {
      wallet: target?.wallet ?? 'realtime',
      userId: target?.userId ?? null,
      tokens: direction === 'add' ? tokens : -tokens,
      reason: reason.trim(),
    }),
  )

  const overLimit = !isSuperAdmin && tokens > ADMIN_ADJUST_LIMIT_TOKENS
  const valid = !!target && tokens > 0 && reason.trim().length > 0 && !overLimit

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    try {
      const r = await adjust.mutate()
      const where = target?.short ?? 'employee'
      const after = typeof r?.balanceTokens === 'number' ? `, now ${formatNumber(r.balanceTokens)}` : ''
      toast(`${signedTokens(direction === 'add' ? tokens : -tokens)} → ${where}${after}`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not adjust tokens')
    }
  }

  return (
    <Modal
      title="Adjust tokens"
      subtitle={`${orgName} · logged as ADMIN_ADJUSTMENT with your id`}
      onClose={adjust.pending ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={adjust.pending}>
            Cancel
          </button>
          <button
            className={`btn ${direction === 'remove' ? 'btn-danger' : 'btn-primary'}`}
            type="submit"
            form="adjust-form"
            disabled={adjust.pending || !valid}
          >
            {adjust.pending && <span className="spinner" />}
            {tokens > 0 ? signedTokens(direction === 'add' ? tokens : -tokens) : 'Adjust'}
          </button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={onSubmit}>
        <Field label="Where">
          <select className="select" value={targetKey} onChange={(e) => setTarget(e.target.value)}>
            {targets.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-grid">
          <Field label="Direction">
            <div className="segmented" role="tablist">
              <button
                type="button"
                className={direction === 'add' ? 'on' : ''}
                onClick={() => setDirection('add')}
              >
                Add
              </button>
              <button
                type="button"
                className={direction === 'remove' ? 'on' : ''}
                onClick={() => setDirection('remove')}
              >
                Remove
              </button>
            </div>
          </Field>
          <Field
            label="Tokens"
            hint={isSuperAdmin ? '10 tokens = 1 minute' : `10 tokens = 1 minute · ADMIN max ${formatNumber(ADMIN_ADJUST_LIMIT_TOKENS)}`}
            error={overLimit ? `ADMIN can adjust at most ${formatNumber(ADMIN_ADJUST_LIMIT_TOKENS)} tokens per call. Ask a SUPERADMIN.` : undefined}
          >
            <input
              className="input"
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </Field>
        </div>
        <Field label="Reason" hint="Required. Shown in the ledger and the activity log.">
          <input
            className="input"
            placeholder="Compensation for outage on 28 Nov"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </Field>
      </form>
    </Modal>
  )
}
