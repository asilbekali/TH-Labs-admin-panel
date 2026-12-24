import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { endpoints, isForbidden, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatCents, formatDateTime, formatNumber, relativeTime } from '../lib/format'
import { agreedHoursHint,
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  ORG_STATUS_TONE,
  canMarkPaid,
  productsOf,
  formatHourly,
  formatVideoPrice,
  formatMargin,
  formatPricePerMinute,
  generatePassword,
  methodLabel,
  tokensFrom,
} from '../lib/b2b'
import type {
  AdminOrgOrder,
  CreateOrgResult,
  B2bSettings,
  CreateOrgInput,
  OrgOrderStatus,
  OrgProduct,
  OrgStatus,
  UpdateB2bSettingsInput,
} from '../lib/types'
import { ORG_ORDER_STATUSES, ORG_STATUSES } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { usePermissions } from '../auth/permissions'
import { Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { MarkPaidDialog, RefundDialog } from '../components/B2bDialogs'
import { PurchaseRequests } from '../components/PurchaseRequests'
import { CountryPicker } from '../components/CountryPicker'
import { DealPicker, ProductBadges } from '../components/DealPicker'
import {
  Badge,
  CopyValue,
  EmptyState,
  ErrorState,
  Field,
  ForbiddenNote,
  InfoNote,
  MissingRouteNote,
  Pagination,
  TableSkeleton,
} from '../components/ui'
import {
  IconBuilding,
  IconCard,
  IconCoin,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconInbox,
  IconEye,
  IconEyeOff,
  IconKey,
} from '../components/icons'

type Tab = 'companies' | 'requests' | 'orders' | 'settings'

/**
 * B2B companies: TH-Labs staff create a company with its owner, set the
 * agreement, confirm bank transfers and correct balances. The company's own
 * panel (employees, buying, giving tokens) is a separate app on /v1/b2b.
 */
export function Companies() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'companies'
  const overview = useQuery((signal) => endpoints.b2bOverview(signal))

  const setTab = (t: Tab) => setParams(t === 'companies' ? {} : { tab: t }, { replace: true })

  if (isMissingRoute(overview.error)) {
    return <MissingRouteNote routes={['/v1/admin/b2b/overview']} what="B2B company" />
  }

  const o = overview.data
  const soldTokens = tokensFrom(o, 'tokensSoldThisMonth', 'secondsSoldThisMonth')

  return (
    <>
      {!!o?.purchaseRequestsPending && tab !== 'requests' && (
        <InfoNote tone="warn" title={o.purchaseRequestsPending === 1 ? 'A company asks to buy less than agreed' : `${o.purchaseRequestsPending} companies ask to buy less than agreed`}>
          <button className="btn btn-sm btn-primary" onClick={() => setTab('requests')}>Answer</button>
        </InfoNote>
      )}
      {tab === 'companies' && <>
      <p className="page-intro">
        Create a company with its owner, its deal and its price per minute (10 tokens = 1 minute). The owner buys
        tokens at that price in the business panel. An admin sets a price once; only a super admin can change it.
      </p>

      <div className="stat-grid section">
        <Stat label="Active companies" value={o ? formatNumber(o.activeOrgs) : null} icon={<IconBuilding />} />
        <Stat
          label="Revenue this month"
          value={o ? formatCents(o.revenueThisMonthCents) : null}
          hint={o ? `${formatNumber(o.ordersPaidThisMonth)} paid orders` : undefined}
          icon={<IconCard />}
          tone="green"
        />
        <Stat
          label="Tokens sold this month"
          value={soldTokens == null ? null : formatNumber(soldTokens)}
          hint={soldTokens == null ? undefined : `${formatNumber(Math.round(soldTokens / 10))} minutes`}
          icon={<IconCoin />}
          tone="violet"
        />
        <Stat
          label="Bank transfers awaiting"
          value={o ? formatNumber(o.bankTransfersAwaiting.count) : null}
          hint={o ? formatCents(o.bankTransfersAwaiting.amountCents) : undefined}
          icon={<IconInbox />}
          tone={o && o.bankTransfersAwaiting.count > 0 ? 'amber' : ''}
          onClick={o && o.bankTransfersAwaiting.count > 0 ? () => setTab('orders') : undefined}
        />
      </div>
      </>}
      {overview.error && <ErrorState error={overview.error} onRetry={overview.refetch} />}

      <div className="toolbar">
        <div className="segmented" role="tablist">
          {(
            [
              ['companies', 'Companies'],
              ['requests', o?.purchaseRequestsPending ? `Purchase requests (${o.purchaseRequestsPending})` : 'Purchase requests'],
              ['orders', 'Orders & bank transfers'],
              ['settings', 'B2B settings'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? 'on' : ''}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'companies' && <CompaniesTab onCreated={overview.refetch} />}
      {tab === 'requests' && <PurchaseRequests onChanged={overview.refetch} />}
      {tab === 'orders' && <OrdersTab onChanged={overview.refetch} />}
      {tab === 'settings' && <SettingsTab />}
    </>
  )
}

function Stat({
  label,
  value,
  hint,
  icon,
  tone = '',
  onClick,
}: {
  label: string
  value: string | null
  hint?: string
  icon: ReactNode
  tone?: string
  onClick?: () => void
}) {
  return (
    <div
      className="stat"
      onClick={onClick}
      style={onClick ? { cursor: 'pointer' } : undefined}
      title={onClick ? 'Open bank transfers' : undefined}
    >
      <div className="stat-top">
        <div className={`stat-icon ${tone}`}>{icon}</div>
        {label}
      </div>
      <div className={`stat-value${value == null ? ' text-faint' : ''}`}>{value ?? '—'}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Companies list                                                              */
/* -------------------------------------------------------------------------- */

function CompaniesTab({ onCreated }: { onCreated: () => void }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<OrgStatus | ''>('')
  const [product, setProduct] = useState<OrgProduct | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [params] = useSearchParams()
  // /companies?new=1: sent here from Users → New user → Company.
  const [creating, setCreating] = useState(params.get('new') === '1')

  const orgs = useQuery(
    (signal) => endpoints.orgs({ page, limit: pageSize, q: q || undefined, status: status || undefined, product: product || undefined }, signal),
    [page, pageSize, q, status, product],
  )

  const rows = orgs.data?.items ?? []
  const total = orgs.data?.total ?? 0

  return (
    <>
      <div className="toolbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            setQ(search.trim())
            setPage(1)
          }}
        >
          <IconSearch />
          <input
            className="input"
            placeholder="Company name or owner email, then Enter…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onBlur={() => {
              if (search.trim() !== q) {
                setQ(search.trim())
                setPage(1)
              }
            }}
          />
        </form>
        <select
          className="select"
          style={{ width: 'auto' }}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as OrgStatus | '')
            setPage(1)
          }}
          aria-label="Status"
        >
          <option value="">All statuses</option>
          {ORG_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          className="select"
          style={{ width: 'auto' }}
          value={product}
          onChange={(e) => {
            setProduct(e.target.value as OrgProduct | '')
            setPage(1)
          }}
          aria-label="Deal"
        >
          <option value="">All deals</option>
          <option value="AI_DUBBING">With AI dubbing</option>
          <option value="REALTIME">With real-time dubbing</option>
        </select>
        <div className="spacer" />
        <button className="btn" onClick={orgs.refetch} disabled={orgs.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <IconPlus />
          New company
        </button>
      </div>

      {isForbidden(orgs.error) ? (
        <ForbiddenNote what="companies" />
      ) : (
        orgs.error && <ErrorState error={orgs.error} onRetry={orgs.refetch} />
      )}

      {orgs.initialLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        !orgs.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Seats</th>
                  <th>Deal</th>
                  <th>Price per minute</th>
                  <th>Tokens left</th>
                  <th>Paid lifetime</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/companies/${o.id}`)}>
                    <td>
                      <Link to={`/companies/${o.id}`} className="cell-user-name" onClick={(e) => e.stopPropagation()}>
                        {o.name}
                      </Link>
                      <div className="cell-user-email">{o.owner ? o.owner.email : 'no owner'}</div>
                    </td>
                    <td>
                      <Badge tone={ORG_STATUS_TONE[o.status]}>{o.status}</Badge>
                    </td>
                    <td className="nowrap">
                      {o.seatsUsed} / {o.seats}
                    </td>
                    <td>
                      <ProductBadges products={productsOf(o)} />
                    </td>
                    <td className="nowrap">
                      {o.dubbingPricePerMinuteCents != null && (
                        <div title={formatVideoPrice(o.dubbingPricePerMinuteCents)}>AI {formatCents(o.dubbingPricePerMinuteCents)}</div>
                      )}
                      {o.pricePerMinuteCents != null && (
                        <div title={formatPricePerMinute(o.pricePerMinuteCents)}>
                          Live {formatCents(o.pricePerMinuteCents)} {!o.customPrice && <Badge>default</Badge>}
                        </div>
                      )}
                    </td>
                    <td className="nowrap">
                      {productsOf(o).includes('AI_DUBBING') && <div>AI {formatNumber(o.dubbingTokensLeft ?? o.dubbingPoolTokens)}</div>}
                      {productsOf(o).includes('REALTIME') && <div>Live {formatNumber(tokensFrom(o, 'tokensLeft', 'secondsLeft'))}</div>}
                    </td>
                    <td>{formatCents(o.paidLifetimeCents)}</td>
                    <td className="nowrap" title={formatDateTime(o.createdAt)}>
                      {relativeTime(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!rows.length && (
              <EmptyState
                title={q || status ? 'No matches' : 'No companies yet'}
                message={q || status ? 'Try another search or status.' : 'Create the first company with its owner and agreement.'}
                action={
                  !q && !status ? (
                    <button className="btn btn-primary" onClick={() => setCreating(true)}>
                      <IconPlus />
                      New company
                    </button>
                  ) : undefined
                }
              />
            )}

            {total > 0 && (
              <Pagination
                page={page}
                pageCount={Math.ceil(total / pageSize)}
                total={total}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={(n) => {
                  setPageSize(n)
                  setPage(1)
                }}
              />
            )}
          </div>
        )
      )}

      {creating && (
        <CreateOrgModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false)
            onCreated()
            orgs.refetch()
            navigate(`/companies/${id}`)
          }}
        />
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* New company                                                                 */
/* -------------------------------------------------------------------------- */

/** "" → undefined, otherwise a whole number. */
function optInt(v: string): number | undefined {
  const t = v.trim()
  if (!t) return undefined
  const n = Math.floor(Number(t))
  return Number.isFinite(n) ? n : undefined
}

function CreateOrgModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { toast, toastError } = useToast()
  const [company, setCompany] = useState({ name: '', legalName: '', taxId: '', country: 'UZ', billingEmail: '' })
  const [owner, setOwner] = useState({ name: '', email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [settingPassword, setSettingPassword] = useState(false)
  /** Set after a successful create: the modal turns into a one-time hand-over screen. */
  const [result, setResult] = useState<CreatedOrg | null>(null)
  /** Null until staff answer: which product is this deal for? */
  const [products, setProducts] = useState<OrgProduct[] | null>(null)
  const live = !!products?.includes('REALTIME')
  const dub = !!products?.includes('AI_DUBBING')
  const [agreement, setAgreement] = useState({
    price: '',
    dubPrice: '',
    dubPilot: '',
    hours: '',
    dubHours: '',
    seats: '10',
    maxTokens: '',
    allowCard: true,
    allowBankTransfer: true,
    pilot: '',
    note: '',
  })

  const create = useMutation((input: CreateOrgInput) => endpoints.createOrg(input))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!products) {
      toastError(new Error('Choose what the deal is for: AI dubbing, real-time dubbing or both.'))
      return
    }
    const input: CreateOrgInput = {
      company: {
        name: company.name.trim(),
        legalName: company.legalName.trim() || undefined,
        taxId: company.taxId.trim() || undefined,
        country: company.country.trim() || undefined,
        billingEmail: company.billingEmail.trim() || undefined,
      },
      owner: { name: owner.name.trim(), email: owner.email.trim() },
      agreement: {
        products,
        ...(live ? { pricePerMinuteCents: optInt(agreement.price) ?? 0, pilotPoolTokens: optInt(agreement.pilot), agreedHoursPerMonth: optInt(agreement.hours) } : {}),
        ...(dub ? { dubbingPricePerMinuteCents: optInt(agreement.dubPrice) ?? 0, pilotDubbingTokens: optInt(agreement.dubPilot), dubbingAgreedHoursPerMonth: optInt(agreement.dubHours) } : {}),
        seats: optInt(agreement.seats) ?? 1,
        maxTokensPerOrder: optInt(agreement.maxTokens),
        allowCard: agreement.allowCard,
        allowBankTransfer: agreement.allowBankTransfer,
        internalNote: agreement.note.trim() || undefined,
      },
    }
    if (live && !((input.agreement.pricePerMinuteCents ?? 0) >= 1)) {
      toastError(new Error('Set the real-time price this company pays per minute.'))
      return
    }
    if (dub && !((input.agreement.dubbingPricePerMinuteCents ?? 0) >= 1)) {
      toastError(new Error('Set the AI dubbing price this company pays per minute of video.'))
      return
    }
    const password = owner.password
    if (password && password.length < 8) {
      toastError(new Error('The password needs at least 8 characters.'))
      return
    }
    let r: CreateOrgResult
    try {
      r = await create.mutate(input)
    } catch (err) {
      toastError(err, 'Could not create the company')
      return
    }

    // Step 2: the first password. Only for an owner account the API just
    // created. A linked existing account keeps the password its person uses.
    let passwordSet = false
    let passwordError: string | null = null
    if (password && !r.ownerLinked) {
      setSettingPassword(true)
      try {
        await endpoints.updateUser(r.ownerUserId, { password })
        passwordSet = true
      } catch (err) {
        passwordError = err instanceof Error ? err.message : String(err)
      } finally {
        setSettingPassword(false)
      }
    }
    toast(`${r.organization.name} created`)
    setResult({ ...r, email: input.owner.email, password: passwordSet ? password : null, passwordError, passwordSkipped: !!password && r.ownerLinked })
  }

  const price = optInt(agreement.price)
  const dubPrice = optInt(agreement.dubPrice)
  const busy = create.pending || settingPassword

  if (result) return <CreatedOrgModal result={result} onDone={() => onCreated(result.organization.id)} />

  return (
    <Modal
      wide
      title="New company"
      subtitle="POST /v1/admin/b2b/orgs: the company, its owner account and the agreement, in one step."
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="create-org-form" disabled={busy}>
            {busy && <span className="spinner" />}
            Create company
          </button>
        </>
      }
    >
      <form id="create-org-form" onSubmit={onSubmit}>
        <h3 style={{ margin: '0 0 8px' }}>Company</h3>
        <div className="form-grid">
          <Field label="Name *">
            <input className="input" required value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} placeholder="Acme" />
          </Field>
          <Field label="Legal name">
            <input className="input" value={company.legalName} onChange={(e) => setCompany({ ...company, legalName: e.target.value })} placeholder="Acme LLC" />
          </Field>
          <Field label="Tax id (STIR)">
            <input className="input" value={company.taxId} onChange={(e) => setCompany({ ...company, taxId: e.target.value })} placeholder="301234567" />
          </Field>
          <Field label="Country">
            <CountryPicker value={company.country} onChange={(country) => setCompany({ ...company, country })} />
          </Field>
          <Field label="Billing email" hint="Defaults to the owner's email.">
            <input className="input" type="email" value={company.billingEmail} onChange={(e) => setCompany({ ...company, billingEmail: e.target.value })} placeholder="accounting@acme.uz" />
          </Field>
        </div>

        <h3 style={{ margin: '14px 0 8px' }}>Owner (company account)</h3>
        <div className="form-grid">
          <Field label="Name *">
            <input className="input" required value={owner.name} onChange={(e) => setOwner({ ...owner, name: e.target.value })} placeholder="Dilshod Rahimov" />
          </Field>
          <Field label="Email *" hint="They sign in to the TH-Labs business panel with this email.">
            <input className="input" type="email" required value={owner.email} onChange={(e) => setOwner({ ...owner, email: e.target.value })} placeholder="dilshod@acme.uz" />
          </Field>
        </div>
        <Field
          label="First password"
          hint="Min 8 characters. You hand it to the company once; they change it in their business panel. Empty = they set their own from the invite email. Ignored if the email already has a TH-Labs account."
          error={owner.password && owner.password.length < 8 ? 'At least 8 characters' : undefined}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input mono"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              value={owner.password}
              onChange={(e) => setOwner({ ...owner, password: e.target.value })}
              placeholder="optional"
            />
            <button type="button" className="btn btn-icon" title={showPassword ? 'Hide' : 'Show'} onClick={() => setShowPassword((v) => !v)}>
              {showPassword ? <IconEyeOff /> : <IconEye />}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setOwner({ ...owner, password: generatePassword() })
                setShowPassword(true)
              }}
            >
              <IconKey />
              Generate
            </button>
          </div>
        </Field>

        <h3 style={{ margin: '14px 0 4px' }}>What is the deal for?</h3>
        <p className="text-muted" style={{ margin: '0 0 10px', fontSize: 13 }}>
          The company only sees and buys what is in its deal. You can add the other product later.
        </p>
        <DealPicker value={products} onChange={setProducts} />

        {dub && (
          <div className="form-grid">
            <Field
              label="AI dubbing price, cents per minute of video *"
              hint={dubPrice != null && dubPrice > 0 ? `${formatVideoPrice(dubPrice)}. The same at every quality.` : 'Agreed from how much they will dub (15 = $0.15/min).'}
            >
              <input className="input" type="number" min={1} required value={agreement.dubPrice} onChange={(e) => setAgreement({ ...agreement, dubPrice: e.target.value })} placeholder="15" />
            </Field>
            <Field label="Agreed hours" hint={agreedHoursHint(Number(agreement.dubHours) || null, dubPrice)}>
              <input className="input" type="number" min={1} max={10000} step={1} value={agreement.dubHours} onChange={(e) => setAgreement({ ...agreement, dubHours: e.target.value })} placeholder="150" />
            </Field>
            <Field label="Free AI dubbing tokens" hint="Pilot, into the company balance at once. 10 tokens = 1 minute.">
              <input className="input" type="number" min={0} value={agreement.dubPilot} onChange={(e) => setAgreement({ ...agreement, dubPilot: e.target.value })} placeholder="0" />
            </Field>
          </div>
        )}
        {live && (
          <div className="form-grid">
            <Field
              label="Real-time price, cents per minute *"
              hint={price != null && price > 0 ? formatHourly(price) : 'What they pay when they buy tokens (25 = $0.25/min = $15/hour).'}
            >
              <input className="input" type="number" min={1} required value={agreement.price} onChange={(e) => setAgreement({ ...agreement, price: e.target.value })} placeholder="25" />
            </Field>
            <Field label="Agreed hours" hint={agreedHoursHint(Number(agreement.hours) || null, price)}>
              <input className="input" type="number" min={1} max={10000} step={1} value={agreement.hours} onChange={(e) => setAgreement({ ...agreement, hours: e.target.value })} placeholder="150" />
            </Field>
            <Field label="Free real-time tokens" hint="Pilot, into the company balance at once.">
              <input className="input" type="number" min={0} value={agreement.pilot} onChange={(e) => setAgreement({ ...agreement, pilot: e.target.value })} placeholder="0" />
            </Field>
          </div>
        )}
        {dub && !live && (
          <InfoNote title="Real-time dubbing: contact us">
            This company will still see real-time dubbing, without a price. It gets one free 3-minute test on the
            playground, once for the whole company, and a button to contact us.
          </InfoNote>
        )}

        <h3 style={{ margin: '14px 0 8px' }}>Agreement</h3>
        <div className="form-grid">
          <Field label="Seats *" hint="Employees who can be active at once.">
            <input className="input" type="number" min={1} required value={agreement.seats} onChange={(e) => setAgreement({ ...agreement, seats: e.target.value })} />
          </Field>
          <Field label="Max tokens per order" hint="Empty = global default.">
            <input className="input" type="number" min={1} value={agreement.maxTokens} onChange={(e) => setAgreement({ ...agreement, maxTokens: e.target.value })} placeholder="default" />
          </Field>
        </div>
        <div className="check-row" style={{ display: 'flex', gap: 18, margin: '4px 0 12px' }}>
          <label className="check">
            <input type="checkbox" checked={agreement.allowCard} onChange={(e) => setAgreement({ ...agreement, allowCard: e.target.checked })} />
            Allow card payment
          </label>
          <label className="check">
            <input type="checkbox" checked={agreement.allowBankTransfer} onChange={(e) => setAgreement({ ...agreement, allowBankTransfer: e.target.checked })} />
            Allow bank transfer
          </label>
        </div>
        <Field label="Internal note" hint="Staff only. The company never sees it.">
          <input className="input" value={agreement.note} onChange={(e) => setAgreement({ ...agreement, note: e.target.value })} placeholder="Signed 12-month pilot, contact: Dilshod" />
        </Field>
      </form>
    </Modal>
  )
}

interface CreatedOrg extends CreateOrgResult {
  email: string
  /** Shown once, then gone: the panel never stores it. */
  password: string | null
  passwordError: string | null
  /** A password was typed, but the owner was an existing account. */
  passwordSkipped: boolean
}

function CreatedOrgModal({ result, onDone }: { result: CreatedOrg; onDone: () => void }) {
  return (
    <Modal
      title={`${result.organization.name} is ready`}
      subtitle="The company account was created."
      onClose={onDone}
      footer={
        <button className="btn btn-primary" onClick={onDone}>
          Open the company
        </button>
      }
    >
      <Field label="Sign-in email">
        <CopyValue value={result.email} />
      </Field>

      {result.password && (
        <>
          <Field label="First password">
            <div className="secret-box">
              <CopyValue value={result.password} />
            </div>
          </Field>
          <InfoNote tone="warn" title="Copy it now: this is the only time it is shown">
            Send it to the company over a private channel. They should change it in the TH-Labs business panel
            after signing in. The invite email they also received still works.
          </InfoNote>
        </>
      )}

      {result.passwordError && (
        <InfoNote tone="warn" title="The company was created, but the password was not set">
          {result.passwordError}. The owner can still set their own password from the invite email, or you can send a
          set-password link from the company page.
        </InfoNote>
      )}

      {result.passwordSkipped && (
        <InfoNote title="Password not changed">
          {result.email} already had a TH-Labs account, so it was linked as the owner and keeps its own password.
        </InfoNote>
      )}

      {!result.password && !result.passwordError && !result.passwordSkipped && (
        <InfoNote title={result.ownerLinked ? 'Existing account linked' : 'Invite sent'}>
          {result.ownerLinked
            ? `${result.email} signs in with the password they already use.`
            : `${result.email} got an email with a link to set their password.`}
        </InfoNote>
      )}
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Orders across all companies                                                 */
/* -------------------------------------------------------------------------- */

export function OrdersTab({ orgId, onChanged }: { orgId?: string; onChanged?: () => void }) {
  const { requireSuperAdmin } = usePermissions()
  const [status, setStatus] = useState<OrgOrderStatus | ''>(orgId ? '' : 'AWAITING_PAYMENT')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [paying, setPaying] = useState<AdminOrgOrder | null>(null)
  const [refunding, setRefunding] = useState<AdminOrgOrder | null>(null)

  const orders = useQuery(
    (signal) => endpoints.orgOrders({ page, limit: pageSize, status: status || undefined, orgId }, signal),
    [page, pageSize, status, orgId],
  )
  const rows = orders.data?.items ?? []
  const total = orders.data?.total ?? 0

  const done = () => {
    setPaying(null)
    setRefunding(null)
    orders.refetch()
    onChanged?.()
  }

  return (
    <>
      <div className="toolbar">
        <select
          className="select"
          style={{ width: 'auto' }}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as OrgOrderStatus | '')
            setPage(1)
          }}
          aria-label="Order status"
        >
          <option value="">All orders</option>
          {ORG_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <div className="spacer" />
        <button className="btn" onClick={orders.refetch} disabled={orders.loading}>
          <IconRefresh />
          Refresh
        </button>
      </div>

      {orders.error && <ErrorState error={orders.error} onRetry={orders.refetch} />}

      {orders.initialLoading ? (
        <TableSkeleton rows={5} cols={7} />
      ) : (
        !orders.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Order</th>
                  {!orgId && <th>Company</th>}
                  <th>Method</th>
                  <th>Tokens</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className="mono nowrap">
                      {o.label}
                      {o.bankReference && <div className="cell-user-email">ref {o.bankReference}</div>}
                    </td>
                    {!orgId && (
                      <td>
                        <Link to={`/companies/${o.org.id}`}>{o.org.name}</Link>
                      </td>
                    )}
                    <td>{methodLabel(o.method)}</td>
                    <td className="nowrap">
                      {formatNumber(tokensFrom(o, 'totalTokens', 'totalSeconds'))}
                      <div className="cell-user-email">{o.wallet === 'dub' ? 'AI dubbing' : 'Real-time'}</div>
                    </td>
                    <td className="nowrap">
                      {formatCents(o.amountCents)}
                      {o.discountCents > 0 && (
                        <div className="cell-user-email">−{formatCents(o.discountCents)} promo</div>
                      )}
                    </td>
                    <td>
                      <Badge tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                      {o.status === 'AWAITING_PAYMENT' && o.expiresAt && (
                        <div className="cell-user-email" title={formatDateTime(o.expiresAt)}>
                          expires {relativeTime(o.expiresAt)}
                        </div>
                      )}
                    </td>
                    <td className="nowrap" title={formatDateTime(o.createdAt)}>
                      {relativeTime(o.createdAt)}
                    </td>
                    <td className="actions nowrap">
                      {canMarkPaid(o) && (
                        <button className="btn btn-sm btn-primary" onClick={() => setPaying(o)}>
                          Mark as paid
                        </button>
                      )}
                      {o.status === 'PAID' && (
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            if (requireSuperAdmin('refunding company orders')) setRefunding(o)
                          }}
                        >
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!rows.length && (
              <EmptyState
                title={status === 'AWAITING_PAYMENT' ? 'No bank transfers awaiting' : 'No orders'}
                message={status ? 'Nothing with this status.' : undefined}
              />
            )}

            {total > 0 && (
              <Pagination
                page={page}
                pageCount={Math.ceil(total / pageSize)}
                total={total}
                pageSize={pageSize}
                onPage={setPage}
                onPageSize={(n) => {
                  setPageSize(n)
                  setPage(1)
                }}
              />
            )}
          </div>
        )
      )}

      {paying && <MarkPaidDialog order={paying} orgName={paying.org?.name ?? ''} onClose={() => setPaying(null)} onDone={done} />}
      {refunding && (
        <RefundDialog order={refunding} orgName={refunding.org?.name ?? ''} onClose={() => setRefunding(null)} onDone={done} />
      )}
    </>
  )
}


/* -------------------------------------------------------------------------- */
/* Global B2B settings (SUPERADMIN)                                            */
/* -------------------------------------------------------------------------- */

const SETTING_FIELDS: Array<{
  key: keyof UpdateB2bSettingsInput
  label: string
  hint: (v: number) => string
}> = [
  { key: 'defaultPricePerMinuteCents', label: 'Default real-time price, cents/min', hint: (v) => formatPricePerMinute(v) },
  { key: 'adminPriceFloorCents', label: 'ADMIN floor, real-time, cents/min', hint: (v) => `ADMIN cannot agree a price below ${formatCents(v)}/min` },
  { key: 'adminDubbingPriceFloorCents', label: 'ADMIN floor, AI dubbing, cents/min', hint: (v) => `ADMIN cannot agree an AI dubbing price below ${formatCents(v)}/min` },
  { key: 'costPerMinuteMilliCents', label: 'Our cost, milli-cents/min', hint: (v) => `${formatCents(v / 1000)}/min, used for margin only` },
  { key: 'maxTokensPerOrder', label: 'Max tokens per order', hint: (v) => `${formatNumber(Math.round(v / 10))} minutes. ADMIN cannot go above this` },
  { key: 'stepTokens', label: 'Order step, tokens', hint: (v) => `Orders are multiples of ${formatNumber(v)}` },
  { key: 'minOrderTokens', label: 'Minimum order, tokens', hint: (v) => `${formatNumber(Math.round(v / 10))} minutes` },
  { key: 'bankTransferExpiryDays', label: 'Bank invoice expires after, days', hint: () => 'An expired invoice can still be marked paid' },
]

function SettingsTab() {
  const { isSuperAdmin, user } = useAuth()
  const settings = useQuery((signal) => (isSuperAdmin ? endpoints.b2bSettings(signal) : Promise.resolve(null)), [isSuperAdmin])

  if (!isSuperAdmin) {
    return (
      <InfoNote title="B2B settings are SUPERADMIN only" tone="warn">
        The global price, price floor, cost and order limits apply to every company. Your role (
        <code>{user?.role ?? 'ADMIN'}</code>) can manage companies and agreements within those limits.
      </InfoNote>
    )
  }
  if (isForbidden(settings.error)) return <ForbiddenNote what="B2B settings" role={user?.role} />
  if (settings.error) return <ErrorState error={settings.error} onRetry={settings.refetch} />
  if (!settings.data) return <TableSkeleton rows={4} cols={2} />
  return <SettingsForm key={settings.data.updatedAt} settings={settings.data} onSaved={settings.refetch} />
}

function SettingsForm({ settings, onSaved }: { settings: B2bSettings; onSaved: () => void }) {
  const { toast, toastError } = useToast()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, String(settings[f.key] ?? '')])),
  )
  const save = useMutation((input: UpdateB2bSettingsInput) => endpoints.updateB2bSettings(input))

  const patch: UpdateB2bSettingsInput = {}
  for (const f of SETTING_FIELDS) {
    const n = Math.floor(Number(values[f.key]))
    if (values[f.key].trim() !== '' && Number.isFinite(n) && n !== settings[f.key]) patch[f.key] = n
  }
  const dirty = Object.keys(patch).length > 0

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!dirty) return
    try {
      await save.mutate(patch)
      toast('B2B settings saved')
      onSaved()
    } catch (err) {
      toastError(err, 'Could not save B2B settings')
    }
  }

  return (
    <form className="card card-pad" onSubmit={onSubmit}>
      <div className="section-head" style={{ marginBottom: 10 }}>
        <h2>Global B2B settings</h2>
        <div className="spacer" />
        <Badge tone={settings.marginAtDefault < 0.5 ? 'amber' : 'green'}>
          margin at default {formatMargin(settings.marginAtDefault)}
        </Badge>
      </div>
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {SETTING_FIELDS.map((f) => {
          const n = Number(values[f.key])
          return (
            <Field key={f.key} label={f.label} hint={Number.isFinite(n) ? f.hint(n) : undefined}>
              <input
                className="input"
                type="number"
                min={0}
                value={values[f.key]}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            </Field>
          )
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="text-faint" style={{ fontSize: 12.5 }}>
          Last changed {relativeTime(settings.updatedAt)}
          {settings.updatedById != null && ` by user #${settings.updatedById}`}. Applies to new orders;
          companies with a custom price keep it.
        </span>
        <div className="spacer" style={{ flex: 1 }} />
        <button className="btn btn-primary" type="submit" disabled={!dirty || save.pending}>
          {save.pending && <span className="spinner" />}
          Save settings
        </button>
      </div>
    </form>
  )
}

