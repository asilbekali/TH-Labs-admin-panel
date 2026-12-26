// A dashboard each person arranges for themselves. It is locked: nothing moves
// until they press "Edit layout". Then drag a card, pull its corner to resize,
// drag new ones in from the "Widgets" list, and "Save layout" locks it again.
// The layout is kept per person in this browser.
import { ArrowDown, ArrowUp, Check, LayoutDashboard, Plus, RotateCcw, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import './board.css'
import { clean, COLS, compact, firstFree, rowsOf, same, settle, type Placed } from './layout'

export interface Widget {
  id: string
  title: string
  icon: LucideIcon
  /** Size in cells when added, and the smallest it can get. */
  w: number
  h: number
  minW: number
  minH: number
  maxH?: number
  render: () => ReactNode
}
export type Slot = Omit<Placed, 'id'>

/** Height of a cell and the space between cells, in px. */
const ROW = 56
const GAP = 12
/** Under this width the board becomes a list. */
const LIST_BELOW = 820

type T = (text: string, vars?: Record<string, string | number>) => string
const plain: T = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? ''))

interface Hold extends Placed {
  /** Dragged in from the widget list, so not on the board yet. */
  isNew: boolean
  mode: 'move' | 'resize'
  /** Over the board. A new widget dropped outside is not added. */
  over: boolean
}
interface State {
  key: string
  widgets: Widget[]
  defaults: Placed[]
  items: Placed[]
  saved: Placed[] | null
  /** Order on a phone, when it was changed there. */
  phone: string[] | null
  hold: Hold | null
  list: boolean
  /** Unlocked. Only now can anything be moved, resized, added or removed. */
  editing: boolean
  justSaved: boolean
}

// ── One board at a time, shared by the page, its buttons and the sidebar ────

let state: State | null = null
let grid: HTMLElement | null = null
let paletteCount = 0
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const set = (patch: Partial<State>) => {
  if (!state) return
  state = { ...state, ...patch }
  emit()
}
const useStore = <R,>(pick: (s: State | null) => R): R => useSyncExternalStore(subscribe, () => pick(state))
const identity = (s: State | null) => s
const palettes = () => paletteCount

const find = (id: string) => state?.widgets.find((w) => w.id === id) ?? null
const limits = (id: string) => find(id)
const storageKey = (key: string) => `thlabs-board:${key}`

/** Layouts of an older version are left out, so everyone gets the new start. */
const VERSION = 2

function read(key: string): { items: Placed[]; phone: string[] | null } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(key)) ?? 'null') as { v?: unknown; items?: unknown; phone?: unknown } | null
    const items = raw?.v === VERSION ? clean(raw.items, limits) : null
    return raw && items ? { items, phone: Array.isArray(raw.phone) ? raw.phone.filter((x): x is string => typeof x === 'string') : null } : null
  } catch {
    return null
  }
}

let savedTimer = 0
/** Keep the layout and lock the board again. */
function save() {
  if (!state) return
  const { items, phone, key, defaults } = state
  const first = same(items, defaults) && !phone
  try {
    if (first) localStorage.removeItem(storageKey(key))
    else localStorage.setItem(storageKey(key), JSON.stringify({ v: VERSION, items, phone }))
  } catch {
    /* blocked storage: the layout still holds for this visit */
  }
  set({ saved: first ? null : items, editing: false, justSaved: true })
  window.clearTimeout(savedTimer)
  savedTimer = window.setTimeout(() => set({ justSaved: false }), 2200)
}
/** Lock it again as it was before. */
function cancel() {
  if (!state) return
  const stored = read(state.key)
  set({ items: state.saved ?? state.defaults, phone: stored?.phone ?? null, editing: false })
}
/** Back to the first layout; it is kept only when they save. */
const reset = () => state && set({ items: state.defaults, phone: null })
const change = (items: Placed[]) => state?.editing && set({ items })
const remove = (id: string) => state && change(compact(state.items.filter((i) => i.id !== id)))
function add(w: Widget) {
  if (!state || state.items.some((i) => i.id === w.id)) return
  change([...state.items, { id: w.id, w: w.w, h: w.h, ...firstFree(state.items, w.w, w.h) }])
  // Show where it went.
  requestAnimationFrame(() => grid?.querySelector(`[data-widget="${w.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}

// ── Dragging ───────────────────────────────────────────────────────────────

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const colWidth = (width: number) => (width - GAP * (COLS - 1)) / COLS
const span = (n: number, cell: number) => n * cell + (n - 1) * GAP
const between = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
  }
  return document.documentElement
}

interface Start {
  widget: Widget
  mode: 'move' | 'resize'
  isNew: boolean
  /** The thing that follows the pointer. */
  el: () => HTMLElement | null
  /** Pointer position inside the card, 0 to 1. */
  grab: { x: number; y: number }
}

/**
 * Follows one pointer from press to release. The card is moved by hand (style,
 * once per frame), React only hears about it when it reaches another cell.
 */
function drag(e: ReactPointerEvent, start: Start) {
  if (!state?.editing || state.hold || !grid || (e.pointerType === 'mouse' && e.button !== 0)) return
  const { widget, mode, isNew } = start
  const id = widget.id
  const board = grid
  const base = state.items
  const from = base.find((i) => i.id === id)
  const slot: Placed = from ?? { id, x: 0, y: rowsOf(base), w: widget.w, h: widget.h }
  const scroller = scrollParent(board)
  const quiet = calm()
  let px = e.clientX
  let py = e.clientY
  const sx = px
  const sy = py
  let active = false
  let frame = 0
  let tilt = 0
  let lastX = px
  let pressTimer = 0
  const touch = e.pointerType !== 'mouse'

  const lift = () => {
    active = true
    document.body.classList.add('wb-dragging')
    set({ hold: { ...slot, isNew, mode, over: !isNew } })
    frame = requestAnimationFrame(step)
  }
  const step = () => {
    frame = requestAnimationFrame(step)
    if (!state?.hold) return
    // Near the edge of the page: scroll it.
    const view = scroller === document.documentElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect()
    const r0 = board.getBoundingClientRect()
    const overX = px > r0.left - 60 && px < r0.right + 60
    if (overX) {
      if (py < view.top + 60) scroller.scrollBy(0, -Math.min(14, (view.top + 60 - py) / 4))
      else if (py > view.bottom - 60) scroller.scrollBy(0, Math.min(14, (py - view.bottom + 60) / 4))
    }
    const r = board.getBoundingClientRect()
    const cw = colWidth(r.width)
    const el = start.el()
    const hold = state.hold
    let next: Hold
    if (mode === 'resize') {
      const left = slot.x * (cw + GAP)
      const top = slot.y * (ROW + GAP)
      const w = between(px - r.left - left + 6, span(widget.minW, cw), r.width - left)
      const h = between(py - r.top - top + 6, span(widget.minH, ROW), span(widget.maxH ?? 40, ROW))
      if (el) {
        el.style.width = `${w}px`
        el.style.height = `${h}px`
      }
      next = { ...hold, w: between(Math.round((w + GAP) / (cw + GAP)), widget.minW, COLS - slot.x), h: between(Math.round((h + GAP) / (ROW + GAP)), widget.minH, widget.maxH ?? 40) }
    } else {
      const width = span(slot.w, cw)
      const height = span(slot.h, ROW)
      const x = px - r.left - start.grab.x * width
      const y = py - r.top - start.grab.y * height
      tilt += (between((px - lastX) * 0.45, -5, 5) - tilt) * 0.14
      lastX += (px - lastX) * 0.35
      if (el) {
        // A new widget floats over the whole window; one from the board stays in it.
        el.style.transform = `translate3d(${isNew ? x + r.left : x}px, ${isNew ? y + r.top : y}px, 0) rotate(${quiet ? 0 : tilt.toFixed(2)}deg)`
        if (isNew) {
          el.style.width = `${width}px`
          el.style.height = `${height}px`
        }
      }
      const over = !isNew || (px > r.left - 20 && px < r.right + 20 && py > r.top - 30 && py < Math.max(r.bottom, view.bottom) + 30)
      next = {
        ...hold,
        over,
        x: between(Math.round(x / (cw + GAP)), 0, COLS - slot.w),
        y: between(Math.round(y / (ROW + GAP)), 0, rowsOf(base) + 2),
      }
    }
    if (next.x !== hold.x || next.y !== hold.y || next.w !== hold.w || next.h !== hold.h || next.over !== hold.over) {
      const { isNew: _n, mode: _m, over, ...cell } = next
      set({ hold: next, items: over ? settle(base, cell) : base })
    }
  }
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    px = ev.clientX
    py = ev.clientY
    if (active) return
    const far = Math.hypot(px - sx, py - sy)
    // A finger that moves first is scrolling; a finger that waits is picking up.
    if (touch) {
      if (far > 8) stop(false)
    } else if (far > 4) lift()
  }
  const stop = (commit: boolean) => {
    window.clearTimeout(pressTimer)
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', cancel)
    window.removeEventListener('keydown', key)
    document.removeEventListener('touchmove', hush)
    document.body.classList.remove('wb-dragging')
    if (!active) return
    const el = start.el()
    if (el && !isNew) {
      // Hand the styles back to React in the same frame, so the card glides home.
      const end = commit ? state?.items.find((i) => i.id === id) : from
      const cw = colWidth(board.getBoundingClientRect().width)
      requestAnimationFrame(() => {
        if (!end) return
        el.style.transform = `translate3d(${end.x * (cw + GAP)}px, ${end.y * (ROW + GAP)}px, 0)`
        el.style.width = `${span(end.w, cw)}px`
        el.style.height = `${span(end.h, ROW)}px`
      })
    }
    set(commit ? { hold: null } : { hold: null, items: base })
    // The click that follows a drag must not open anything.
    const swallow = (ev: Event) => {
      ev.stopPropagation()
      ev.preventDefault()
    }
    window.addEventListener('click', swallow, { capture: true, once: true })
    window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60)
  }
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return
    stop(true)
  }
  const cancel = (ev: PointerEvent) => ev.pointerId === e.pointerId && stop(false)
  const key = (ev: globalThis.KeyboardEvent) => ev.key === 'Escape' && stop(false)
  const hush = (ev: TouchEvent) => active && ev.preventDefault()
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', cancel)
  window.addEventListener('keydown', key)
  if (touch) {
    document.addEventListener('touchmove', hush, { passive: false })
    if (mode === 'resize') lift()
    else pressTimer = window.setTimeout(lift, 260)
  }
}

// ── The board ──────────────────────────────────────────────────────────────

const useIsoEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * `boardKey` names the board and the person, e.g. "portal:42". `defaults` is
 * the layout everyone starts with; widgets left out of it wait in the list.
 */
export function Board({ boardKey, widgets, defaults, t = plain }: { boardKey: string; widgets: Widget[]; defaults: Record<string, Slot>; t?: T }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  // Which widgets exist can change with the data (a product joins the deal).
  const ids = widgets.map((w) => w.id).join()

  useIsoEffect(() => {
    state = { ...(state?.key === boardKey ? state : blank(boardKey)), widgets }
    const start = compact(widgets.filter((w) => defaults[w.id]).map((w) => ({ id: w.id, ...defaults[w.id]! })))
    const stored = read(boardKey)
    state = { ...state, defaults: start, saved: stored?.items ?? null, items: stored?.items ?? start, phone: stored?.phone ?? null, hold: null, editing: false }
    emit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardKey, ids])
  // Texts and icons follow the language; the content is always the page's latest.
  useIsoEffect(() => {
    if (state?.key === boardKey) state.widgets = widgets
  })
  useIsoEffect(() => {
    grid = ref.current
    return () => {
      grid = null
      state = null
      emit()
    }
  }, [boardKey])
  useIsoEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      if (!w) return
      setWidth(w)
      if (state && state.list !== w < LIST_BELOW) set({ list: w < LIST_BELOW })
    }
    measure()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const s = useStore(identity)
  const ready = s?.key === boardKey && (width > 0 || typeof ResizeObserver !== 'function')
  const by = (id: string) => widgets.find((w) => w.id === id)

  if (!ready || !s) return <div ref={ref} className="wb" />
  if (s.list) return <List ref_={ref} s={s} by={by} t={t} />

  const cw = colWidth(width)
  const hold = s.hold
  const place = (i: Placed): CSSProperties => ({ width: span(i.w, cw), height: span(i.h, ROW), transform: `translate3d(${i.x * (cw + GAP)}px, ${i.y * (ROW + GAP)}px, 0)` })
  const rows = rowsOf(s.items) + (s.editing ? 2 : 0)
  const target = hold && hold.over ? s.items.find((i) => i.id === hold.id) : null
  return (
    <div ref={ref} className="wb" data-editing={s.editing || undefined} data-holding={!!hold || undefined} style={{ height: Math.max(0, span(rows, ROW)) }}>
      {s.editing && (
        <div aria-hidden className="wb-cells" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridAutoRows: ROW, gap: GAP }}>
          {Array.from({ length: rows * COLS }, (_, i) => <span key={i} />)}
        </div>
      )}
      {target && <div aria-hidden className="wb-target" style={place(target)} />}
      {/* Kept in the order of the widget list, so moving a card never remounts it. */}
      {widgets.map((w) => {
        const item = s.items.find((i) => i.id === w.id)
        if (!item || (hold?.isNew && hold.id === w.id)) return null
        return <Item key={w.id} widget={w} item={item} style={place(item)} held={hold?.id === w.id ? hold.mode : undefined} editing={s.editing} t={t} />
      })}
      {hold?.isNew && <Floating widget={by(hold.id)!} />}
    </div>
  )
}

const blank = (key: string): State => ({ key, widgets: [], defaults: [], items: [], saved: null, phone: null, hold: null, list: false, editing: false, justSaved: false })

function Item({ widget, item, style, held, editing, t }: { widget: Widget; item: Placed; style: CSSProperties; held?: 'move' | 'resize'; editing: boolean; t: T }) {
  const ref = useRef<HTMLDivElement>(null)
  const el = useCallback(() => ref.current, [])
  const hint = useId()
  const onPointerDown = (e: ReactPointerEvent) => {
    const at = e.target as HTMLElement
    if (at.closest('[data-corner]')) {
      e.preventDefault()
      return drag(e, { widget, mode: 'resize', isNew: false, el, grab: { x: 0, y: 0 } })
    }
    if (at.closest('button')) return
    const r = ref.current!.getBoundingClientRect()
    drag(e, { widget, mode: 'move', isNew: false, el, grab: { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } })
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      return remove(widget.id)
    }
    if (!step || !state) return
    e.preventDefault()
    const [dx, dy] = step as [number, number]
    const next = e.shiftKey
      ? { ...item, w: between(item.w + dx, widget.minW, COLS - item.x), h: between(item.h + dy, widget.minH, widget.maxH ?? 40) }
      : { ...item, x: between(item.x + dx, 0, COLS - item.w), y: Math.max(0, item.y + dy) }
    change(settle(state.items, next))
  }
  return (
    <div
      ref={ref}
      data-widget={widget.id}
      data-held={held}
      className="wb-item"
      // While it is held the pointer owns the position (see drag()).
      style={held === 'move' ? { width: style.width, height: style.height } : held === 'resize' ? { transform: style.transform } : style}
      onPointerDown={editing ? onPointerDown : undefined}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* While editing, a card is something to move: its own links and buttons wait. */}
      <div className="wb-body" inert={editing}>{widget.render()}</div>
      {editing && (
        <>
          <button type="button" className="wb-key" onKeyDown={onKey} aria-describedby={hint}>
            {t('Move {title}', { title: widget.title })}
            <span id={hint} hidden>{t('Arrow keys move it, Shift and arrow keys resize it, Delete removes it.')}</span>
          </button>
          <button type="button" className="wb-x" aria-label={t('Remove {title}', { title: widget.title })} title={t('Remove')} onClick={() => remove(widget.id)}>
            <X size={14} strokeWidth={2.25} aria-hidden />
          </button>
          <span data-corner aria-hidden className="wb-corner" title={t('Resize')}>
            <svg viewBox="0 0 14 14" width="14" height="14"><path d="M12 5.5v1A5.5 5.5 0 0 1 6.5 12h-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </span>
        </>
      )}
    </div>
  )
}

/** A widget on its way from the list to the board. */
function Floating({ widget }: { widget: Widget }) {
  return createPortal(
    <div data-floating className="wb-float">
      <div className="wb-body">{widget.render()}</div>
    </div>,
    document.body,
  )
}
const floating = () => document.querySelector<HTMLElement>('[data-floating]')

// ── Phones: the same cards, one under another ──────────────────────────────

function List({ ref_, s, by, t }: { ref_: React.RefObject<HTMLDivElement | null>; s: State; by: (id: string) => Widget | undefined; t: T }) {
  const natural = [...s.items].sort((a, b) => a.y - b.y || a.x - b.x).map((i) => i.id)
  const order = s.phone ? [...s.phone.filter((id) => natural.includes(id)), ...natural.filter((id) => !s.phone!.includes(id))] : natural
  const shift = (id: string, by_: number) => {
    const from = order.indexOf(id)
    const next = [...order]
    next.splice(from, 1)
    next.splice(from + by_, 0, id)
    set({ phone: next })
  }
  return (
    <div ref={ref_} className="wb wb-list">
      {order.map((id, i) => {
        const w = by(id)
        const item = s.items.find((x) => x.id === id)
        if (!w || !item) return null
        return (
          <div key={id} data-widget={id} className="wb-cell" data-wide={item.w > 5 || item.h > 4 || undefined} style={{ minHeight: span(Math.min(item.h, w.h), ROW) }}>
            {s.editing && (
              <div className="wb-tools">
                <span>{w.title}</span>
                <button type="button" aria-label={t('Move {title} up', { title: w.title })} disabled={i === 0} onClick={() => shift(id, -1)}><ArrowUp size={16} aria-hidden /></button>
                <button type="button" aria-label={t('Move {title} down', { title: w.title })} disabled={i === order.length - 1} onClick={() => shift(id, 1)}><ArrowDown size={16} aria-hidden /></button>
                <button type="button" aria-label={t('Remove {title}', { title: w.title })} onClick={() => remove(id)}><X size={16} aria-hidden /></button>
              </div>
            )}
            <div className="wb-body" inert={s.editing}>{w.render()}</div>
          </div>
        )
      })}
    </div>
  )
}

// ── Buttons and the widget list ────────────────────────────────────────────

/** "Edit layout", and while editing: Widgets, Reset, Cancel and Save layout. */
export function BoardActions({ t = plain }: { t?: T }) {
  const s = useStore(identity)
  const inSidebar = useSyncExternalStore(subscribe, palettes) > 0
  if (!s) return null
  if (!s.editing) {
    return (
      <button type="button" className="wb-btn" data-tone={s.justSaved ? 'lime' : undefined} onClick={() => set({ editing: true, justSaved: false })} aria-live="polite">
        {s.justSaved ? <Check size={16} strokeWidth={2.5} aria-hidden /> : <LayoutDashboard size={16} aria-hidden />}
        {s.justSaved ? t('Saved') : t('Edit layout')}
      </button>
    )
  }
  const first = same(s.items, s.defaults) && !s.phone
  return (
    <>
      {!inSidebar && <AddWidget t={t} />}
      {!first && <button type="button" className="wb-btn" onClick={reset}><RotateCcw size={16} aria-hidden />{t('Reset')}</button>}
      <button type="button" className="wb-btn" onClick={cancel}>{t('Cancel')}</button>
      <button type="button" className="wb-btn" data-tone="ink" onClick={save}><Check size={16} strokeWidth={2.5} aria-hidden />{t('Save layout')}</button>
    </>
  )
}

/** The widget list behind a button, where the sidebar has no room for it. */
function AddWidget({ t }: { t: T }) {
  const s = useStore(identity)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const holding = !!s?.hold
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  if (!s) return null
  const left = s.widgets.filter((w) => !s.items.some((i) => i.id === w.id)).length
  return (
    <div ref={ref} className="wb-add">
      <button type="button" className="wb-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Plus size={16} aria-hidden />
        {t('Widgets')}
        {left > 0 && <span className="wb-count">{left}</span>}
      </button>
      {/* Hidden, not closed, while dragging: the drag started inside it. */}
      {open && <div className="wb-pop" data-hidden={holding || undefined}><Tiles t={t} /></div>}
    </div>
  )
}

function Tiles({ t }: { t: T }) {
  const s = useStore(identity)
  if (!s?.editing) return null
  // Waiting ones first; the ones already on the board stay in the list, dimmed.
  const on = (w: Widget) => s.items.some((i) => i.id === w.id) && !(s.hold?.isNew && s.hold.id === w.id)
  return (
    <div className="wb-tiles">
      {[...s.widgets].sort((a, b) => Number(on(a)) - Number(on(b))).filter((w) => !on(w) || !s.defaults.some((d) => d.id === w.id)).map((w) => (
        <button
          key={w.id}
          type="button"
          className="wb-tile"
          disabled={on(w) || s.hold?.id === w.id}
          title={t('Drag it to the board, or click to add')}
          onPointerDown={(e) => {
            if (s.list || on(w)) return
            const r = e.currentTarget.getBoundingClientRect()
            drag(e, { widget: w, mode: 'move', isNew: true, el: floating, grab: { x: 0.32, y: Math.min(0.5, (e.clientY - r.top) / r.height / 2) } })
          }}
          onClick={() => add(w)}
        >
          <span className="wb-tile-icon"><w.icon size={16} strokeWidth={1.8} aria-hidden /></span>
          <span className="wb-tile-text"><strong>{w.title}</strong><small>{t('{w} × {h} cells', { w: w.w, h: w.h })}</small></span>
        </button>
      ))}
    </div>
  )
}

/** "Widgets" in the sidebar. Shows only on a page with a board. */
export function BoardPalette({ t = plain }: { t?: T }) {
  const s = useStore(identity)
  const show = !!s?.editing && !s.list
  useIsoEffect(() => {
    if (!show) return
    paletteCount++
    emit()
    return () => {
      paletteCount--
      emit()
    }
  }, [show])
  if (!show || !s.widgets.some((w) => !s.defaults.some((d) => d.id === w.id) || !s.items.some((i) => i.id === w.id))) return null
  return (
    <section className="wb-palette" aria-label={t('Widgets')}>
      <p>{t('Widgets')}</p>
      <Tiles t={t} />
    </section>
  )
}

/** How many rows of `rowHeight` fit, so a list ends with a whole row. */
export function useRows<T extends HTMLElement = HTMLDivElement>(rowHeight: number, fallback = 5): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [n, setN] = useState(fallback)
  useIsoEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(() => {
      // In the phone list the card grows with its content instead.
      const fixed = el.closest('.wb-item, .wb-float')
      setN(fixed ? Math.max(1, Math.floor((el.clientHeight + 1) / rowHeight)) : fallback)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [rowHeight, fallback])
  return [ref, n]
}
