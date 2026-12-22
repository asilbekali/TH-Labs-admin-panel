import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import {
  formatDateTime,
  formatNumber,
  formatRealtime,
  formatTokens,
  initialsOf,
  relativeTime,
} from '../lib/format'
import type {
  ApiUser,
  CreateUserInput,
  GiftCreditsInput,
  OrgProduct,
  Role,
  UpdateUserInput,
  Wallet,
} from '../lib/types'
import { GIFT_CREDITS_MAX, ROLES, WALLET_LABEL, dubTokensOf } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { GuardedIconButton, usePermissions } from '../auth/permissions'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { ProductBadges } from '../components/DealPicker'
import {
  Badge,
  EmptyState,
  ErrorState,
  Field,
  InfoNote,
  Pagination,
  RoleBadge,
  TableSkeleton,
} from '../components/ui'
import {
  IconEdit,
  IconEye,
  IconGift,
  IconMail,
  IconRefresh,
  IconSearch,
  IconShield,
  IconTrash,
  IconUserPlus,
} from '../components/icons'

type SortKey = 'name' | 'email' | 'role' | 'createdAt' | 'id'
type SortDir = 'asc' | 'desc'

export function Users() {
  const { toast, toastError } = useToast()
  const { user: me } = useAuth()
  const { isSuperAdmin } = usePermissions()
  const users = useQuery((signal) => endpoints.users(signal))

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'B2C' | 'B2B'>('ALL')
  const [productFilter, setProductFilter] = useState<'ALL' | OrgProduct | 'BOTH'>('ALL')
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ApiUser | null>(null)
  const [deleting, setDeleting] = useState<ApiUser | null>(null)
  const [changingRole, setChangingRole] = useState<ApiUser | null>(null)
  const [gifting, setGifting] = useState<ApiUser | null>(null)

  const removeUser = useMutation((id: number | string) => endpoints.deleteUser(id))

  // The API returns every user in one unpaginated payload, so filtering,
  // sorting and paging all happen client-side.
  const filtered = useMemo(() => {
    const rows = users.data ?? []
    const q = search.trim().toLowerCase()

    const matched = rows.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false
      if (typeFilter !== 'ALL' && (u.accountType ?? 'B2C') !== typeFilter) return false
      if (productFilter === 'BOTH' && (u.products?.length ?? 0) < 2) return false
      if (productFilter !== 'ALL' && productFilter !== 'BOTH' && !u.products?.includes(productFilter)) return false
      if (!q) return true
      return (
        String(u.name ?? '').toLowerCase().includes(q) ||
        String(u.email ?? '').toLowerCase().includes(q) ||
        String(u.id ?? '').includes(q)
      )
    })

    const dir = sortDir === 'asc' ? 1 : -1
    return [...matched].sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      if (sortKey === 'createdAt') {
        return (new Date(String(av)).getTime() - new Date(String(bv)).getTime()) * dir
      }
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
      return String(av ?? '').localeCompare(String(bv ?? '')) * dir
    })
  }, [users.data, search, roleFilter, typeFilter, productFilter, sortKey, sortDir])

  const pageCount = Math.ceil(filtered.length / pageSize)
  const safePage = Math.min(page, Math.max(pageCount, 1))
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'createdAt' ? 'desc' : 'asc')
    }
    setPage(1)
  }

  function sortHead(key: SortKey, label: string) {
    return (
      <th className="sortable" onClick={() => toggleSort(key)}>
        {label}
        {sortKey === key && <span className="sort-caret">{sortDir === 'asc' ? '▲' : '▼'}</span>}
      </th>
    )
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await removeUser.mutate(deleting.id)
      toast(`Deleted ${deleting.name || deleting.email}`)
      setDeleting(null)
      users.refetch()
    } catch (err) {
      toastError(err, 'Could not delete the user')
    }
  }

  return (
    <>
      <p className="page-intro">
        Every registered account, from <code>GET /v1/users/all-users-data</code>. That endpoint has
        no pagination or search — it returns every user in one payload — so searching, sorting and
        paging below all happen in the browser.
      </p>

      <div className="toolbar">
        <div className="search">
          <IconSearch />
          <input
            className="input"
            placeholder="Search name, email or ID…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>

        <select
          className="select"
          style={{ width: 'auto' }}
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value as 'ALL' | Role)
            setPage(1)
          }}
          aria-label="Filter by role"
        >
          <option value="ALL">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          className="select"
          style={{ width: 'auto' }}
          value={productFilter}
          onChange={(e) => {
            setProductFilter(e.target.value as typeof productFilter)
            setPage(1)
          }}
          aria-label="Filter by product"
        >
          <option value="ALL">All products</option>
          <option value="AI_DUBBING">AI dubbing</option>
          <option value="REALTIME">Real-time dubbing</option>
          <option value="BOTH">Both</option>
        </select>

        <div className="segmented" role="tablist" aria-label="Account type">
          {(
            [
              ['ALL', 'All'],
              ['B2C', 'Private (B2C)'],
              ['B2B', 'Company (B2B)'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={typeFilter === key}
              className={typeFilter === key ? 'on' : ''}
              onClick={() => {
                setTypeFilter(key)
                setPage(1)
              }}
            >
              {label} {users.data ? formatNumber(key === 'ALL' ? users.data.length : users.data.filter((u) => (u.accountType ?? 'B2C') === key).length) : ''}
            </button>
          ))}
        </div>

        <div className="spacer" />

        <button className="btn" onClick={users.refetch} disabled={users.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn btn-primary" onClick={() => setCreating(true)}>
          <IconUserPlus />
          New user
        </button>
      </div>

      {users.error && <ErrorState error={users.error} onRetry={users.refetch} />}

      {users.initialLoading ? (
        <TableSkeleton rows={8} cols={7} />
      ) : (
        !users.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {sortHead('name', 'User')}
                  {sortHead('id', 'ID')}
                  {sortHead('role', 'Role')}
                  <th>Account</th>
                  <th title="Company: what its deal covers. Private: what the person has used.">Uses</th>
                  <th title="AI-dubbing tokens">Dub tokens</th>
                  <th title="Bought real-time dubbing time">Real-time</th>
                  {sortHead('createdAt', 'Joined')}
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => (
                  <tr key={String(u.id)}>
                    <td>
                      <div className="cell-user">
                        <div className="avatar">{initialsOf(u.name, u.email)}</div>
                        <div style={{ minWidth: 0 }}>
                          <div className="cell-user-name">{u.name || '—'}</div>
                          <div className="cell-user-email">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{String(u.id)}</td>
                    <td>
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="nowrap">
                      {u.accountType === 'B2B' ? (
                        <>
                          <Badge tone="violet">B2B</Badge>
                          {u.company && (
                            <div className="cell-user-email">
                              <Link to={`/companies/${u.company.id}`}>{u.company.name}</Link>
                              {u.company.role === 'OWNER' ? ' · owner' : ''}
                            </div>
                          )}
                        </>
                      ) : (
                        <Badge>B2C</Badge>
                      )}
                    </td>
                    <td>
                      <ProductBadges products={u.products ?? []} empty={<span className="text-faint">nothing yet</span>} />
                    </td>
                    <td className="nowrap">
                      {formatNumber(dubTokensOf(u) ?? undefined)}
                      {u.freeDubUsed === false && (
                        <span className="text-faint" title="Has not used their one free dub">
                          {' '}
                          +free
                        </span>
                      )}
                    </td>
                    <td className="nowrap">
                      {u.realtimeUnlimited ? 'Unlimited' : formatRealtime(u.realtimeSeconds)}
                    </td>
                    <td className="nowrap" title={formatDateTime(u.createdAt)}>
                      {relativeTime(u.createdAt)}
                    </td>
                    <td className="actions">
                      <Link className="btn btn-icon" to={`/users/${u.id}`} title="View details">
                        <IconEye />
                      </Link>
                      <button
                        className="btn btn-icon"
                        onClick={() => setEditing(u)}
                        title="Edit user"
                      >
                        <IconEdit />
                      </button>
                      <Link
                        className="btn btn-icon"
                        to={`/mail?to=${encodeURIComponent(u.email)}`}
                        title="Send email"
                      >
                        <IconMail />
                      </Link>
                      <GuardedIconButton
                        action="gifting tokens or minutes"
                        title="Gift tokens or minutes"
                        onClick={() => setGifting(u)}
                      >
                        <IconGift />
                      </GuardedIconButton>
                      {/* An ADMIN may move other accounts between USER and
                          ADMIN; its own role and SUPERADMIN accounts stay
                          SUPERADMIN-only, which the API enforces too. */}
                      {isSuperAdmin || (u.id !== me?.id && u.role !== 'SUPERADMIN') ? (
                        <button
                          className="btn btn-icon"
                          onClick={() => setChangingRole(u)}
                          title="Change role"
                        >
                          <IconShield />
                        </button>
                      ) : (
                        <GuardedIconButton
                          action="changing this account's role"
                          title="Change role"
                          onClick={() => setChangingRole(u)}
                        >
                          <IconShield />
                        </GuardedIconButton>
                      )}
                      {/* The API lets anyone delete their own account; only a
                          SUPERADMIN reaches somebody else's. */}
                      {u.id === me?.id ? (
                        <button
                          className="btn btn-icon danger"
                          onClick={() => setDeleting(u)}
                          title="Delete user"
                        >
                          <IconTrash />
                        </button>
                      ) : (
                        <GuardedIconButton
                          action="deleting other users"
                          title="Delete user"
                          danger
                          onClick={() => setDeleting(u)}
                        >
                          <IconTrash />
                        </GuardedIconButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!visible.length && (
              <EmptyState
                title={filtered.length === 0 && (search || roleFilter !== 'ALL' || typeFilter !== 'ALL' || productFilter !== 'ALL') ? 'No matches' : 'No users yet'}
                message={
                  search || roleFilter !== 'ALL' || typeFilter !== 'ALL' || productFilter !== 'ALL'
                    ? 'Try a different search term or filter.'
                    : 'Users will appear here once people register.'
                }
              />
            )}

            {filtered.length > 0 && (
              <Pagination
                page={safePage}
                pageCount={pageCount}
                total={filtered.length}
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
        <CreateUserModal
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            users.refetch()
          }}
        />
      )}

      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            users.refetch()
          }}
        />
      )}

      {changingRole && (
        <ChangeRoleModal
          user={changingRole}
          isSelf={me?.id === changingRole.id}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setChangingRole(null)}
          onDone={() => {
            setChangingRole(null)
            users.refetch()
          }}
        />
      )}

      {gifting && (
        <GiftCreditsModal
          user={gifting}
          onClose={() => setGifting(null)}
          onDone={() => {
            setGifting(null)
            users.refetch()
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this user?"
          destructive
          confirmLabel="Delete user"
          pending={removeUser.pending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
          message={
            <>
              <strong style={{ color: 'var(--text)' }}>
                {deleting.name || deleting.email}
              </strong>{' '}
              will be permanently removed. This cannot be undone.
            </>
          }
        />
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Create                                                                      */
/* -------------------------------------------------------------------------- */

function CreateUserModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast, toastError } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState<CreateUserInput>({ name: '', email: '', password: '' })
  const create = useMutation((input: CreateUserInput) => endpoints.createUser(input))

  const passwordTooShort = form.password.length > 0 && form.password.length < 8

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    try {
      await create.mutate({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      })
      toast(`Created ${form.email}`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not create the user')
    }
  }

  return (
    <Modal
      title="New account"
      subtitle="A private person, or a company with its own deal and price?"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={create.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            form="create-user-form"
            type="submit"
            disabled={create.pending || passwordTooShort}
          >
            {create.pending && <span className="spinner" />}
            Create user
          </button>
        </>
      }
    >
      <div className="deal-picker" role="radiogroup" aria-label="Account type">
        <button type="button" role="radio" aria-checked className="deal-choice on">
          <span className="deal-dot" aria-hidden />
          <span>
            <strong>Private (B2C)</strong>
            <small>One person. Buys at the public price, both products.</small>
          </span>
        </button>
        <button type="button" role="radio" aria-checked={false} className="deal-choice" onClick={() => navigate('/companies?new=1')}>
          <span className="deal-dot" aria-hidden />
          <span>
            <strong>Company (B2B)</strong>
            <small>Next: AI dubbing, real-time dubbing or both, and the price.</small>
          </span>
        </button>
      </div>
      <form id="create-user-form" onSubmit={onSubmit}>
        <Field label="Full name">
          <input
            className="input"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="John Doe"
          />
        </Field>
        <Field label="Email">
          <input
            className="input"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="john.doe@example.com"
          />
        </Field>
        <Field
          label="Password"
          hint="Minimum 8 characters."
          error={passwordTooShort ? 'Password must be at least 8 characters.' : undefined}
        >
          <input
            className="input"
            type="password"
            required
            minLength={8}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Edit                                                                        */
/* -------------------------------------------------------------------------- */

export function EditUserModal({
  user,
  onClose,
  onDone,
}: {
  user: ApiUser
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [name, setName] = useState(String(user.name ?? ''))
  const [email, setEmail] = useState(String(user.email ?? ''))
  const [password, setPassword] = useState('')

  const update = useMutation((input: UpdateUserInput) => endpoints.updateUser(user.id, input))

  const passwordTooShort = password.length > 0 && password.length < 8

  async function onSubmit(e: FormEvent) {
    e.preventDefault()

    // UpdateUserDto has every field optional — send only what actually changed
    // so an unrelated field can't be clobbered.
    const patch: UpdateUserInput = {}
    if (name.trim() !== user.name) patch.name = name.trim()
    if (email.trim() !== user.email) patch.email = email.trim()
    if (password) patch.password = password

    if (!Object.keys(patch).length) {
      onClose()
      return
    }

    try {
      await update.mutate(patch)
      toast('User updated')
      onDone()
    } catch (err) {
      toastError(err, 'Could not update the user')
    }
  }

  return (
    <Modal
      title="Edit user"
      subtitle={`PATCH /v1/users/${user.id} — only changed fields are sent.`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={update.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            form="edit-user-form"
            type="submit"
            disabled={update.pending || passwordTooShort}
          >
            {update.pending && <span className="spinner" />}
            Save changes
          </button>
        </>
      }
    >
      <form id="edit-user-form" onSubmit={onSubmit}>
        <Field label="Full name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email">
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field
          label="New password"
          hint="Leave blank to keep the current password."
          error={passwordTooShort ? 'Password must be at least 8 characters.' : undefined}
        >
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </Field>
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Role change — ADMIN: USER <-> ADMIN; SUPERADMIN: any                       */
/* -------------------------------------------------------------------------- */

/**
 * PATCH /v1/users/:id/role.
 *
 * The role is what the whole panel gates on, so the dialog names the exact
 * account and spells out the transition rather than relying on the operator
 * remembering which row they clicked.
 */
function ChangeRoleModal({
  user,
  isSelf,
  isSuperAdmin,
  onClose,
  onDone,
}: {
  user: ApiUser
  isSelf: boolean
  isSuperAdmin: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [role, setRole] = useState<Role>(user.role)

  const change = useMutation((next: Role) => endpoints.changeUserRole(user.id, next))
  const unchanged = role === user.role
  // Mirrors the API: only a SUPERADMIN can hand out SUPERADMIN.
  const options = isSuperAdmin ? ROLES : ROLES.filter((r) => r !== 'SUPERADMIN')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (unchanged) {
      onClose()
      return
    }
    try {
      await change.mutate(role)
      toast(`${user.email} is now ${role}`)
      onDone()
    } catch (err) {
      toastError(err, 'Could not change the role')
    }
  }

  return (
    <Modal
      title="Change this user's role"
      subtitle={
        isSuperAdmin
          ? 'You can set any role.'
          : 'As an ADMIN you can switch accounts between USER and ADMIN.'
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={change.pending}>
            Cancel
          </button>
          <button
            className="btn btn-danger"
            form="change-role-form"
            type="submit"
            disabled={change.pending || unchanged}
          >
            {change.pending && <span className="spinner" />}
            Change role
          </button>
        </>
      }
    >
      <form id="change-role-form" onSubmit={onSubmit}>
        <div className="confirm-target">
          <div className="avatar">{initialsOf(user.name, user.email)}</div>
          <div>
            <div className="cell-user-name">{user.name || '—'}</div>
            <div className="cell-user-email">{user.email}</div>
          </div>
          <div className="spacer" />
          <RoleBadge role={user.role} />
        </div>

        <Field label="New role">
          <select
            className="select"
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {options.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>

        {!unchanged && (
          <div className="alert warn">
            <div className="alert-body">
              <strong>
                {user.email} will change from {user.role} to {role}.
              </strong>
              {role === 'SUPERADMIN' && (
                <span>
                  SUPERADMIN satisfies every role check on the API — this account will be able to
                  change roles, delete users and delete credit packs.
                </span>
              )}
              {role === 'USER' && (
                <span>This account will lose access to the admin panel entirely.</span>
              )}
              {isSelf && (
                <span>
                  This is your own account. Demoting yourself will sign you out of the panel.
                </span>
              )}
            </div>
          </div>
        )}
      </form>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* Gift credits — SUPERADMIN only                                              */
/* -------------------------------------------------------------------------- */

/**
 * POST /v1/admin/billing/users/:id/credits.
 *
 * Free credits are the one thing here given away rather than sold, so — like
 * the role dialog — this names the exact account and spells out the amount
 * before anything is sent. A gift cannot be taken back from the panel.
 */
export function GiftCreditsModal({
  user,
  onClose,
  onDone,
}: {
  user: ApiUser
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [wallet, setWallet] = useState<Wallet>('DUB')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  const gift = useMutation((input: GiftCreditsInput) => endpoints.giftCredits(user.id, input))

  // Real-time is typed in minutes (how support thinks about it) and sent as
  // seconds (how the API stores it). The API's 1–100,000 cap is on the number
  // it receives, so the minutes cap is derived from it.
  const realtime = wallet === 'REALTIME'
  const max = realtime ? Math.floor(GIFT_CREDITS_MAX / 60) : GIFT_CREDITS_MAX
  const entered = Number(amount)
  const valid = Number.isInteger(entered) && entered >= 1 && entered <= max
  const invalid = amount !== '' && !valid
  const credits = realtime ? entered * 60 : entered
  const unit = realtime ? 'minutes' : 'tokens'

  const balance = realtime
    ? typeof user.realtimeSeconds === 'number'
      ? user.realtimeSeconds
      : null
    : dubTokensOf(user)
  const show = (n: number) => (realtime ? formatRealtime(n) : formatTokens(n))

  function pickWallet(next: Wallet) {
    setWallet(next)
    setAmount('')
    gift.reset()
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    try {
      const input: GiftCreditsInput = { credits, wallet }
      if (note.trim()) input.note = note.trim()
      const result = await gift.mutate(input)
      toast(
        `Gifted ${show(credits)} of ${WALLET_LABEL[wallet].toLowerCase()} to ${user.email}` +
          (typeof result?.balance === 'number' ? ` — balance ${show(result.balance)}` : ''),
      )
      onDone()
    } catch (err) {
      // A missing route gets the note below instead of a bare "Cannot POST".
      if (!isMissingRoute(err)) toastError(err, 'Could not send the gift')
    }
  }

  return (
    <Modal
      title="Gift for free"
      subtitle="Added to the chosen wallet straight away, with no payment. This cannot be undone here."
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={gift.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            form="gift-credits-form"
            type="submit"
            disabled={gift.pending || !valid}
          >
            {gift.pending && <span className="spinner" />}
            {valid ? `Gift ${show(credits)}` : `Gift ${unit}`}
          </button>
        </>
      }
    >
      <form id="gift-credits-form" onSubmit={onSubmit}>
        <div className="confirm-target">
          <div className="avatar">{initialsOf(user.name, user.email)}</div>
          <div>
            <div className="cell-user-name">{user.name || '—'}</div>
            <div className="cell-user-email">{user.email}</div>
          </div>
          <div className="spacer" />
          {balance != null && <span className="text-faint nowrap">{show(balance)} now</span>}
        </div>

        <Field
          label="Wallet"
          hint="The two never pay for each other: tokens cannot buy a live call, minutes cannot buy a dub."
        >
          <div className="segmented" role="tablist" aria-label="Wallet">
            {(['DUB', 'REALTIME'] as const).map((w) => (
              <button
                key={w}
                type="button"
                role="tab"
                aria-selected={wallet === w}
                className={wallet === w ? 'on' : ''}
                onClick={() => pickWallet(w)}
              >
                {WALLET_LABEL[w]} · {w === 'DUB' ? 'tokens' : 'minutes'}
              </button>
            ))}
          </div>
        </Field>

        <Field
          label={realtime ? 'Minutes to gift' : 'Tokens to gift'}
          hint={
            valid && balance != null
              ? `New balance: ${show(balance + credits)}.`
              : valid && realtime
                ? `Sent as ${formatNumber(credits)} seconds.`
                : `A whole number from 1 to ${formatNumber(max)}.`
          }
          error={invalid ? `Enter a whole number from 1 to ${formatNumber(max)}.` : undefined}
        >
          <input
            className="input"
            type="number"
            inputMode="numeric"
            min={1}
            max={max}
            step={1}
            required
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={realtime ? '10' : '500'}
          />
        </Field>

        <Field
          label="Note (optional)"
          hint="The user sees this next to the gift in their credit history."
        >
          <input
            className="input"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Thanks for the bug reports"
          />
        </Field>

        {isMissingRoute(gift.error) && (
          <InfoNote tone="warn" title="The API cannot gift yet">
            This API build has no <code>POST /v1/admin/billing/users/:id/credits</code> — deploy
            the API, then try again. Nothing was granted.
          </InfoNote>
        )}
      </form>
    </Modal>
  )
}
