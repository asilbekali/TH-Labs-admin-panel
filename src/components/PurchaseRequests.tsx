import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '../lib/useApi'
import { endpoints, isMissingRoute } from '../lib/api'
import { TOKENS_PER_HOUR } from '../lib/b2b'
import { formatCents, formatNumber, relativeTime } from '../lib/format'
import type { PurchaseRequest } from '../lib/types'
import { useToast } from './Toast'
import { Badge, EmptyState, ErrorState, TableSkeleton } from './ui'

const hours = (tokens: number) => formatNumber(Math.round((tokens / TOKENS_PER_HOUR) * 10) / 10)

const STATUS = {
  PENDING: ['amber', 'Waiting for you'],
  APPROVED: ['green', 'Allowed, not bought yet'],
  DECLINED: ['red', 'Declined'],
  CANCELLED: ['', 'Taken back'],
  USED: ['green', 'Bought'],
} as const

/**
 * Companies that want to buy less than their agreed hours. Staff see what the
 * company says and what it really did, then allow it once or decline it.
 * With `orgId`: that company's requests only, and nothing at all when it has none.
 */
export function PurchaseRequests({ orgId, onChanged }: { orgId?: string; onChanged?: () => void }) {
  const [show, setShow] = useState<'open' | 'all'>(orgId ? 'all' : 'open')
  const q = useQuery((signal) => endpoints.purchaseRequests({ show, orgId }, signal), [show, orgId])
  const items = q.data?.items ?? []

  if (orgId && !items.length) return null
  const list = (
    <div className="preq-list">
      {items.map((r) => (
        <Request key={r.id} r={r} showOrg={!orgId} onDone={() => { q.refetch(); onChanged?.() }} />
      ))}
    </div>
  )
  if (orgId) {
    return (
      <div className="section">
        <div className="section-head"><h2>Requests to buy less</h2></div>
        {list}
      </div>
    )
  }
  return (
    <>
      <div className="toolbar">
        <div className="segmented" role="tablist">
          {([['open', 'To answer'], ['all', 'All']] as const).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={show === key} className={show === key ? 'on' : ''} onClick={() => setShow(key)}>{label}</button>
          ))}
        </div>
      </div>
      {q.error && !isMissingRoute(q.error) && <ErrorState error={q.error} onRetry={q.refetch} />}
      {q.initialLoading ? <TableSkeleton rows={3} cols={4} /> : items.length ? list : !q.error && (
        <div className="card"><EmptyState title="No requests" message="When a company wants to buy less than its agreed hours, it shows here." /></div>
      )}
    </>
  )
}

function Request({ r, showOrg, onDone }: { r: PurchaseRequest; showOrg: boolean; onDone: () => void }) {
  const { toast, toastError } = useToast()
  const [reply, setReply] = useState('')
  const answer = useMutation((v: 'approve' | 'decline') => endpoints.answerPurchaseRequest(r.id, v, reply.trim() || undefined))
  const [tone, label] = STATUS[r.status]
  const send = async (v: 'approve' | 'decline') => {
    try {
      await answer.mutate(v)
      toast(v === 'approve' ? `${r.org.name} can buy ${hours(r.tokens)} hours now.` : 'Declined. The company got an email.')
      onDone()
    } catch (e) {
      toastError(e)
    }
  }
  return (
    <article className="card card-pad preq">
      <div className="preq-top">
        <h3>
          {showOrg && <><Link to={`/companies/${r.org.id}`}>{r.org.name}</Link> wants </>}
          {hours(r.tokens)} hours{r.agreedHours != null && <> instead of {formatNumber(r.agreedHours)}</>}
        </h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <blockquote>{r.note}</blockquote>
      <ul className="preq-facts">
        <li>{r.wallet === 'dub' ? 'AI dubbing' : 'Real-time'}, {formatNumber(r.tokens)} tokens{r.amountCents != null && `, ${formatCents(r.amountCents)}`}</li>
        <li>Last 90 days: bought {hours(r.boughtLast90DaysTokens)} hours in {formatNumber(r.purchasesLast90Days)} {r.purchasesLast90Days === 1 ? 'purchase' : 'purchases'}</li>
        <li>{r.askedBefore ? `Asked ${formatNumber(r.askedBefore)} ${r.askedBefore === 1 ? 'time' : 'times'} before, allowed ${formatNumber(r.allowedBefore)}` : 'First time it asks'}</li>
        <li>{relativeTime(r.createdAt)}</li>
      </ul>
      {r.reply && <p className="preq-reply">Your answer: {r.reply}</p>}
      {r.status === 'PENDING' && (
        <div className="preq-answer">
          <input className="input" placeholder="Message to the company (optional)" aria-label="Message to the company" maxLength={500} value={reply} onChange={(e) => setReply(e.target.value)} />
          <button className="btn" disabled={answer.pending} onClick={() => void send('decline')}>Decline</button>
          <button className="btn btn-primary" disabled={answer.pending} onClick={() => void send('approve')}>Allow once</button>
        </div>
      )}
      {r.status === 'APPROVED' && (
        <div className="preq-answer"><button className="btn" disabled={answer.pending} onClick={() => void send('decline')}>Take permission back</button></div>
      )}
    </article>
  )
}
