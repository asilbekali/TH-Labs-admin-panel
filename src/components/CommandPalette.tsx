import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Command } from '../lib/commands'
import { PALETTE_KEY } from '../lib/commands'
import { IconSearch } from './icons'

/** Every letter of the query, in order, somewhere in the text. */
function score(text: string, q: string) {
  if (!q) return 1
  const t = text.toLowerCase()
  if (t.includes(q)) return 3 - t.indexOf(q) / 100
  let i = 0
  for (const ch of t) if (ch === q[i]) i++
  return i === q.length ? 1 : 0
}

/**
 * Jump anywhere with the keyboard: ⌘K / Ctrl+K (or the search pill in the top
 * bar) opens it, typing filters, arrows move, Enter goes, Esc closes. Mounted
 * only while open, so every opening starts with an empty search.
 */
export function CommandPalette({ onClose, commands }: { onClose: () => void; commands: Command[] }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase()
    return commands
      .map((c) => ({ c, s: score(`${c.label} ${c.keywords ?? ''} ${c.group}`, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.c)
  }, [commands, q])

  useEffect(() => {
    const r = requestAnimationFrame(() => input.current?.focus())
    return () => cancelAnimationFrame(r)
  }, [])

  useEffect(() => {
    list.current?.querySelector<HTMLElement>('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const go = (c: Command | undefined) => {
    if (!c) return
    onClose()
    if (c.to) navigate(c.to)
    c.run?.()
  }

  return (
    <div className="cmdk-backdrop" onMouseDown={onClose}>
      <div
        className="cmdk"
        role="dialog"
        aria-label="Go to"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAt((i) => (i + 1) % Math.max(1, shown.length))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setAt((i) => (i - 1 + shown.length) % Math.max(1, shown.length))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            go(shown[at])
          } else if (e.key === 'Escape') {
            onClose()
          }
        }}
      >
        <div className="cmdk-search">
          <IconSearch />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setAt(0)
            }}
            placeholder="Where do you want to go?"
            aria-label="Search pages and actions"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="cmdk-list" ref={list}>
          {shown.length === 0 && <div className="cmdk-empty">Nothing matches “{q}”.</div>}
          {shown.map((c, i) => {
            const Icon = c.icon
            const head = i === 0 || shown[i - 1].group !== c.group
            return (
              <div key={c.id}>
                {head && !q && <div className="cmdk-group">{c.group}</div>}
                <button
                  type="button"
                  className={`cmdk-item${i === at ? ' on' : ''}`}
                  style={{ animationDelay: `${Math.min(i, 10) * 18}ms` }}
                  onMouseMove={() => setAt(i)}
                  onClick={() => go(c)}
                >
                  <Icon />
                  <span>{c.label}</span>
                  {i === at && <kbd className="cmdk-enter">↵</kbd>}
                </button>
              </div>
            )
          })}
        </div>
        <div className="cmdk-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>{PALETTE_KEY}</kbd> anytime
          </span>
        </div>
      </div>
    </div>
  )
}
