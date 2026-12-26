import { useState, type FormEvent } from 'react'
import { endpoints } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import { formatDateTime, initialsOf, relativeTime } from '../lib/format'
import type { Admin, CreateAdminInput, Role, UpdateAdminInput } from '../lib/types'
import { ROLE_MEANS, STAFF_ROLES } from '../lib/types'
import { useAuth } from '../auth/AuthContext'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import {
  EmptyState,
  ErrorState,
  Field,
  RoleBadge,
  TableSkeleton,
} from '../components/ui'
import { IconEdit, IconEye, IconPlus, IconRefresh, IconTrash } from '../components/icons'

const PANEL_ROLES: Role[] = ['GUEST', ...STAFF_ROLES]

export function Admins() {
  const { user, isSuperAdmin } = useAuth()
  const { toast, toastError } = useToast()

  const admins = useQuery((signal) => endpoints.admins(signal))
  const remove = useMutation((id: number) => endpoints.deleteAdmin(id))

  const [creating, setCreating] = useState<Role | null>(null)
  const [editing, setEditing] = useState<Admin | null>(null)
  const [deleting, setDeleting] = useState<Admin | null>(null)

  async function confirmDelete() {
    if (!deleting) return
    try {
      await remove.mutate(Number(deleting.id))
      toast(`Removed ${deleting.name || deleting.email}`)
      setDeleting(null)
      admins.refetch()
    } catch (err) {
      toastError(err, 'Could not remove the admin')
    }
  }

  const rows = admins.data ?? []

  return (
    <>
      <p className="page-intro">
        {isSuperAdmin
          ? 'Everyone who can open this panel. Only a super admin can change staff accounts.'
          : 'Guests see our progress and cannot change anything. You can add, change and remove guests. Staff accounts are changed by a super admin.'}
      </p>

      <div className="toolbar">
        <div className="spacer" />
        <button className="btn" onClick={admins.refetch} disabled={admins.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className={`btn${isSuperAdmin ? '' : ' btn-primary'}`} onClick={() => setCreating('GUEST')}>
          <IconEye />
          New guest
        </button>
        {isSuperAdmin && (
          <button className="btn btn-primary" onClick={() => setCreating('ADMIN')}>
            <IconPlus />
            New admin
          </button>
        )}
      </div>

      {admins.error && <ErrorState error={admins.error} onRetry={admins.refetch} />}

      {admins.initialLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : (
        !admins.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Role</th>
                  <th>What they can do</th>
                  <th>Added</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const isSelf = user?.id === a.id
                  return (
                    <tr key={String(a.id)}>
                      <td>
                        <div className="cell-user">
                          <div className="avatar">{initialsOf(a.name, a.email)}</div>
                          <div style={{ minWidth: 0 }}>
                            <div className="cell-user-name">
                              {a.name || '—'}
                              {isSelf && (
                                <span className="badge blue" style={{ marginLeft: 8 }}>
                                  You
                                </span>
                              )}
                            </div>
                            <div className="cell-user-email">{a.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <RoleBadge role={a.role} />
                      </td>
                      <td className="text-muted" style={{ minWidth: 260 }}>{ROLE_MEANS[a.role as Role] ?? ''}</td>
                      <td className="nowrap" title={formatDateTime(a.createdAt)}>
                        {relativeTime(a.createdAt)}
                      </td>
                      <td className="actions">
                        {(isSuperAdmin || a.role === 'GUEST') && (
                          <>
                        <button
                          className="btn btn-icon"
                          onClick={() => setEditing(a)}
                          title={`Change ${a.name || a.email}`}
                        >
                          <IconEdit />
                        </button>
                        <button
                          className="btn btn-icon danger"
                          onClick={() => setDeleting(a)}
                          // Removing your own account would end the session
                          // mid-flight and lock you out of the panel.
                          disabled={isSelf}
                          title={isSelf ? 'You cannot remove your own account' : `Remove ${a.name || a.email}`}
                        >
                          <IconTrash />
                        </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {!rows.length && (
              <EmptyState
                title="No guests yet"
                message="Add one for a shareholder or a teacher who wants to see our progress."
              />
            )}
          </div>
        )
      )}

      {creating && (
        <AdminForm
          mode="create"
          startRole={creating}
          onClose={() => setCreating(null)}
          onDone={() => {
            setCreating(null)
            admins.refetch()
          }}
        />
      )}

      {editing && (
        <AdminForm
          mode="edit"
          admin={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            admins.refetch()
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Remove this account?"
          destructive
          confirmLabel="Remove"
          pending={remove.pending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
          message={
            <>
              <strong style={{ color: 'var(--text)' }}>{deleting.name || deleting.email}</strong>{' '}
              will lose access to the admin panel immediately.
            </>
          }
        />
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Create / edit form                                                          */
/* -------------------------------------------------------------------------- */

function AdminForm({
  mode,
  admin,
  startRole = 'ADMIN',
  onClose,
  onDone,
}: {
  mode: 'create' | 'edit'
  startRole?: Role
  admin?: Admin
  onClose: () => void
  onDone: () => void
}) {
  const { toast, toastError } = useToast()
  const [name, setName] = useState(String(admin?.name ?? ''))
  const [email, setEmail] = useState(String(admin?.email ?? ''))
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>((admin?.role as Role) ?? startRole)
  const { isSuperAdmin } = useAuth()
  const guest = role === 'GUEST'

  const save = useMutation(async (payload: CreateAdminInput | UpdateAdminInput) => {
    if (mode === 'create') return endpoints.createAdmin(payload as CreateAdminInput)
    return endpoints.updateAdmin(Number(admin!.id), payload as UpdateAdminInput)
  })

  const passwordTooShort = password.length > 0 && password.length < 8

  async function onSubmit(e: FormEvent) {
    e.preventDefault()

    let payload: CreateAdminInput | UpdateAdminInput
    if (mode === 'create') {
      payload = { name: name.trim(), email: email.trim(), password, role }
    } else {
      // Send only what changed, so a blank password field doesn't reset one.
      const patch: UpdateAdminInput = {}
      if (name.trim() !== admin?.name) patch.name = name.trim()
      if (email.trim() !== admin?.email) patch.email = email.trim()
      if (role !== admin?.role) patch.role = role
      if (password) patch.password = password

      if (!Object.keys(patch).length) {
        onClose()
        return
      }
      payload = patch
    }

    try {
      await save.mutate(payload)
      toast(mode === 'create' ? `${name.trim()} can sign in now` : 'Saved')
      onDone()
    } catch (err) {
      toastError(err, 'Could not save the account')
    }
  }

  return (
    <Modal
      title={mode === 'create' ? (guest ? 'New guest' : 'New admin') : `Change ${admin?.name || admin?.email}`}
      subtitle={mode === 'create' ? 'Give them the email and password yourself. We do not email it.' : admin?.email}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={save.pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            form="admin-form"
            type="submit"
            disabled={save.pending || passwordTooShort}
          >
            {save.pending && <span className="spinner" />}
            {mode === 'create' ? (guest ? 'Add guest' : 'Add admin') : 'Save changes'}
          </button>
        </>
      }
    >
      <form id="admin-form" onSubmit={onSubmit}>
        <Field label="Full name">
          <input
            className="input"
            required={mode === 'create'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
          />
        </Field>
        <Field label="Email">
          <input
            className="input"
            type="email"
            required={mode === 'create'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane.doe@example.com"
          />
        </Field>
        <Field
          label={mode === 'create' ? 'Password' : 'New password'}
          hint={
            mode === 'create'
              ? 'Minimum 8 characters.'
              : 'Leave blank to keep the current password.'
          }
          error={passwordTooShort ? 'Password must be at least 8 characters.' : undefined}
        >
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required={mode === 'create'}
            minLength={mode === 'create' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {isSuperAdmin ? (
          <Field label="Role" hint={ROLE_MEANS[role]}>
            <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {PANEL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="text-muted" style={{ margin: 0 }}>{ROLE_MEANS.GUEST}</p>
        )}
      </form>
    </Modal>
  )
}
