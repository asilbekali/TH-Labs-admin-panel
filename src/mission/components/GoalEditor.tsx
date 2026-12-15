import { useState } from 'react'
import { Plus, Target, Trash2, X } from 'lucide-react'
import {
  DEFAULT_GOALS,
  MAX_GOALS,
  METRICS,
  isMoney,
  newGoalId,
  saveGoals,
  type Goal,
  type GoalMetric,
} from '../goals'

/** Typed amounts are dollars (or a count); goals keep cents. */
const toField = (n: number | undefined, money: boolean) => (n == null ? '' : String(money ? n / 100 : n))
const fromField = (v: string, money: boolean) => {
  const n = Number(v.replace(/[,\s$]/g, ''))
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(money ? n * 100 : n)
}

interface Row {
  id: string
  label: string
  metric: GoalMetric
  money: boolean
  target: string
  current: string
}

const toRow = (g: Goal): Row => ({
  id: g.id,
  label: g.label,
  metric: g.metric,
  money: isMoney(g),
  target: toField(g.target, isMoney(g)),
  current: toField(g.current, isMoney(g)),
})

/**
 * Where admins set the team's goals. Opened from the goals card on Mission
 * control; "Set the next goal" opens it with that goal's new target filled in
 * and highlighted.
 */
export function GoalEditor({
  goals,
  focus,
  onClose,
}: {
  goals: Goal[]
  /** A reached goal to move on: its id and the suggested next target. */
  focus?: { id: string; target: number } | null
  onClose: () => void
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    goals.map((g) => {
      const r = toRow(g)
      return focus?.id === g.id ? { ...r, target: toField(focus.target, r.money) } : r
    }),
  )
  const [error, setError] = useState<string | null>(null)

  const patch = (id: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)))

  const save = () => {
    const out: Goal[] = []
    for (const r of rows) {
      const money = r.metric === 'manual' ? r.money : METRICS[r.metric].money
      const target = fromField(r.target, money)
      if (!r.label.trim()) return setError('Every goal needs a name.')
      if (!target) return setError(`"${r.label}" needs a target above zero.`)
      const goal: Goal = { id: r.id, label: r.label.trim(), metric: r.metric, target }
      if (r.metric === 'manual') {
        goal.money = money
        goal.current = fromField(r.current, money) ?? 0
      }
      out.push(goal)
    }
    saveGoals(out)
    onClose()
  }

  return (
    <div className="modal-backdrop mc-goal-modal" onMouseDown={onClose}>
      <div className="modal wide" role="dialog" aria-label="Team goals" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="mc-goal-modal-icon">
            <Target size={20} strokeWidth={1.75} />
          </span>
          <div style={{ flex: 1 }}>
            <h2>Team goals</h2>
            <p>Up to {MAX_GOALS} goals show on the office screen. Hit one, set the next.</p>
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>

        <div className="modal-body">
          <div className="mc-goal-rows">
            {rows.map((r, i) => {
              const money = r.metric === 'manual' ? r.money : METRICS[r.metric].money
              const focused = focus?.id === r.id
              return (
                <div key={r.id} className={`mc-goal-edit${focused ? ' focused' : ''}`}>
                  <div className="mc-goal-edit-head">
                    <span className="mc-goal-edit-n">{i + 1}</span>
                    <input
                      className="input"
                      value={r.label}
                      onChange={(e) => patch(r.id, { label: e.target.value })}
                      placeholder="Name, e.g. MRR"
                      aria-label="Goal name"
                    />
                    <button
                      type="button"
                      className="btn btn-icon"
                      onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                      aria-label={`Remove ${r.label || 'goal'}`}
                      title="Remove"
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <div className="mc-goal-edit-grid">
                    <label className="field">
                      <span>What it follows</span>
                      <select
                        className="select"
                        value={r.metric}
                        onChange={(e) => patch(r.id, { metric: e.target.value as GoalMetric })}
                      >
                        {(Object.keys(METRICS) as GoalMetric[]).map((m) => (
                          <option key={m} value={m}>
                            {METRICS[m].label}
                          </option>
                        ))}
                      </select>
                      <small>{METRICS[r.metric].hint}</small>
                    </label>
                    {r.metric === 'manual' && (
                      <label className="field">
                        <span>Where we are now{money ? ', $' : ''}</span>
                        <input
                          className="input"
                          inputMode="decimal"
                          value={r.current}
                          onChange={(e) => patch(r.id, { current: e.target.value })}
                          placeholder="0"
                        />
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={r.money}
                            onChange={(e) => patch(r.id, { money: e.target.checked })}
                          />
                          It is money (dollars)
                        </label>
                      </label>
                    )}
                    <label className="field">
                      <span>Target{money ? ', $' : ''}</span>
                      <input
                        className="input"
                        inputMode="decimal"
                        value={r.target}
                        onChange={(e) => patch(r.id, { target: e.target.value })}
                        placeholder={money ? '5000' : '100'}
                        autoFocus={focused}
                      />
                      {focused && <small className="mc-goal-suggest">Suggested next goal. Change it if you like.</small>}
                    </label>
                  </div>
                </div>
              )
            })}
          </div>

          {rows.length < MAX_GOALS && (
            <button
              type="button"
              className="btn mc-goal-add"
              onClick={() =>
                setRows((rs) => [
                  ...rs,
                  { id: newGoalId(), label: 'MRR', metric: 'manual', money: true, target: '5000', current: '' },
                ])
              }
            >
              <Plus /> Add a goal
            </button>
          )}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={() => setRows(DEFAULT_GOALS.map(toRow))}>
            Reset to the defaults
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            Save goals
          </button>
        </div>
      </div>
    </div>
  )
}
