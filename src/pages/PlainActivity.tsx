import { useEffect, useMemo, useState } from 'react'
import { Building2, CircleUser, Clapperboard, CreditCard, Mail, RefreshCw, Search, ShieldCheck, type LucideIcon } from 'lucide-react'
import { endpoints } from '../lib/api'
import { useQuery } from '../lib/useApi'
import { formatDateTime } from '../lib/format'
import { dayLabel, dayOf, peopleLog, toPlain, type LogKind } from '../lib/plainLog'
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui'

const ICON: Record<LogKind, LucideIcon> = { account: CircleUser, money: CreditCard, company: Building2, dubbing: Clapperboard, message: Mail, staff: ShieldCheck }

type Show = 'all' | 'staff' | 'failed'
const SHOW: Array<[Show, string]> = [['all', 'Everyone'], ['staff', 'Our team'], ['failed', 'Did not work']]
const PAGE = 100

/** For everyone on the team: who did what, in normal sentences. */
export function PlainActivity() {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])

  const logs = useQuery(
    (signal) => peopleLog({ limit, q: q || undefined, staff: show === 'staff' || undefined, success: show === 'failed' ? false : undefined }, signal),
    [limit, q, show],
  )
  const users = useQuery((signal) => endpoints.users(signal))
  const days = useMemo(() => {
    const names = new Map((users.data ?? []).filter((u) => u.name).map((u) => [Number(u.id), String(u.name)]))
    const out: Array<{ day: string; list: ReturnType<typeof toPlain> }> = []
    for (const e of toPlain(logs.data?.rows ?? [], names)) {
      const day = dayOf(e.at)
      if (out[out.length - 1]?.day !== day) out.push({ day, list: [] })
      out[out.length - 1].list.push(e)
    }
    return out
  }, [logs.data, users.data])

  return (
    <>
      <div className="toolbar">
        <div className="search">
          <Search aria-hidden />
          <input className="input" placeholder="Search a person or an action" aria-label="Search the log" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="segmented" role="group" aria-label="Show">
          {SHOW.map(([k, label]) => <button key={k} type="button" aria-pressed={show === k} className={show === k ? 'on' : ''} onClick={() => { setShow(k); setLimit(PAGE) }}>{label}</button>)}
        </div>
        <div className="spacer" />
        <button className="btn" onClick={logs.refetch} disabled={logs.loading}><RefreshCw aria-hidden />Refresh</button>
      </div>

      {logs.error ? <ErrorState error={logs.error} onRetry={logs.refetch} /> : logs.initialLoading ? <TableSkeleton rows={8} cols={2} /> : !days.length ? (
        <div className="card"><EmptyState title={q || show !== 'all' ? 'Nothing found' : 'Nothing has happened yet'} message={q || show !== 'all' ? 'Try another word, or show everyone.' : undefined} /></div>
      ) : (
        <div className="plain">
          {days.map(({ day, list }) => (
            <section key={day} className="card plain-day">
              <h2>{dayLabel(day)}</h2>
              <ul>
                {list.map((e) => {
                  const Icon = ICON[e.kind]
                  return (
                    <li key={e.key}>
                      <span className={`w-icon${e.ok ? '' : ' bad'}`}><Icon aria-hidden /></span>
                      <div>
                        <p><strong>{e.who}</strong> {e.did}{e.times > 1 && <em>{e.times} times</em>}</p>
                        {!e.ok && <p className="plain-why">It did not work. {e.reason}</p>}
                      </div>
                      <time dateTime={e.at} title={formatDateTime(e.at)}>{new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {limit < 200 && (logs.data?.rows.length ?? 0) >= limit && <button type="button" className="btn plain-more" onClick={() => setLimit(200)}>Show more</button>}
        </div>
      )}
    </>
  )
}
