import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { endpoints, isMissingRoute } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { formatDateTime, formatNumber, relativeTime } from '../lib/format'
import type { RealtimeGuest } from '../lib/types'
import { EmptyState, ErrorState, InfoNote, MissingRouteNote, Pagination, TableSkeleton } from '../components/ui'
import { IconMail, IconRefresh, IconSearch } from '../components/icons'

const keyOf = (email: string) => email.trim().toLowerCase()

/**
 * People who joined a two-way call from an invite link and ticked "Send me
 * TH-Labs emails". Any ADMIN or SUPERADMIN can see them and write to them:
 * pick people here, then "Email selected" opens Send email with them filled in.
 */
export function Guests() {
  const navigate = useNavigate()
  const guests = useQuery((signal) => endpoints.realtimeGuests(signal))
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const filtered = useMemo(() => {
    const rows = guests.data?.items ?? []
    const q = search.trim().toLowerCase()
    return q ? rows.filter((g) => g.email.toLowerCase().includes(q) || g.name.toLowerCase().includes(q)) : rows
  }, [guests.data, search])
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize)
  const allOn = filtered.length > 0 && filtered.every((g) => selected.has(keyOf(g.email)))

  function toggle(g: RealtimeGuest, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(keyOf(g.email))
      else next.delete(keyOf(g.email))
      return next
    })
  }

  function emailSelected() {
    const params = new URLSearchParams()
    for (const g of guests.data?.items ?? []) if (selected.has(keyOf(g.email))) params.append('to', g.email)
    navigate(`/mail?${params.toString()}`)
  }

  if (isMissingRoute(guests.error)) {
    return <MissingRouteNote routes={['/v1/admin/realtime-guests/list']} what="two-way guest" />
  }

  return (
    <>
      <p className="page-intro">
        People who joined a two-way call from an invite link and agreed to TH-Labs emails. Guests who did not
        agree are never listed. Pick people and press Email selected to write to them; each one gets their own
        copy.
      </p>

      <div className="toolbar">
        <div className="search">
          <IconSearch />
          <input
            className="input"
            placeholder="Search name or email…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <span className="text-faint">
          {formatNumber(filtered.length)} guest{filtered.length === 1 ? '' : 's'}
          {selected.size > 0 && ` · ${formatNumber(selected.size)} selected`}
        </span>
        <div className="spacer" />
        <button className="btn" onClick={guests.refetch} disabled={guests.loading}>
          <IconRefresh />
          Refresh
        </button>
        <button className="btn btn-primary" disabled={!selected.size} onClick={emailSelected}>
          <IconMail />
          Email selected
        </button>
      </div>

      {selected.size > 200 && (
        <InfoNote tone="warn" title="Too many for one send">
          One email can go to at most 200 people. Narrow the selection.
        </InfoNote>
      )}
      {guests.error && <ErrorState error={guests.error} onRetry={guests.refetch} />}

      {guests.initialLoading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : (
        !guests.error && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allOn}
                      onChange={(e) =>
                        setSelected((prev) => {
                          const next = new Set(prev)
                          for (const g of filtered) e.target.checked ? next.add(keyOf(g.email)) : next.delete(keyOf(g.email))
                          return next
                        })
                      }
                    />
                  </th>
                  <th>Guest</th>
                  <th>Calls joined</th>
                  <th>Last joined</th>
                  <th>First joined</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={keyOf(g.email)}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${g.email}`}
                        checked={selected.has(keyOf(g.email))}
                        onChange={(e) => toggle(g, e.target.checked)}
                      />
                    </td>
                    <td>
                      <div className="cell-user-name">{g.name || '—'}</div>
                      <div className="cell-user-email">{g.email}</div>
                    </td>
                    <td>{formatNumber(g.meetings)}</td>
                    <td className="nowrap" title={formatDateTime(g.lastJoinedAt)}>
                      {relativeTime(g.lastJoinedAt)}
                    </td>
                    <td className="nowrap" title={formatDateTime(g.firstJoinedAt)}>
                      {relativeTime(g.firstJoinedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <EmptyState
                title={search ? 'Nobody matches' : 'No guests yet'}
                message={search ? undefined : 'Guests appear here when they join a two-way call and agree to emails.'}
              />
            )}
            {filtered.length > 0 && (
              <Pagination
                page={page}
                pageCount={Math.ceil(filtered.length / pageSize)}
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
    </>
  )
}
