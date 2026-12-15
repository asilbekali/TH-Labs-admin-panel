import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Code,
  CreditCard,
  FileText,
  Mic,
  Play,
  Settings,
  Sparkles,
  Video,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { BUILDINGS, GATE } from '../config'
import { busiestPage, initials } from '../snapshot'
import type { ActionIcon, LiveUser, PageId, Snapshot } from '../types'

/** City box inside column 2; the iso origin sits so the tallest roof clears the top. */
const CITY_W = 620
const CITY_H = 396
const CX = CITY_W / 2
const CY = 262
const STEP = 100
/** Half the width of a building's footprint. */
const W = 46
const MIN_H = 36
const MAX_EXTRA = 86
const DRONE_MIN_Y = 30
const SPRING = { type: 'spring', stiffness: 260, damping: 20 } as const

const iso = (i: number, j: number) => ({ x: CX + (i - j) * STEP, y: CY + (i + j) * (STEP / 2) })
const GATE_XY = iso(GATE.i, GATE.j)

const ICONS: Record<ActionIcon, LucideIcon> = {
  video: Video,
  mic: Mic,
  speech: Volume2,
  code: Code,
  play: Play,
  card: CreditCard,
  docs: FileText,
  settings: Settings,
  sparkles: Sparkles,
}

export function City({ s, activeIds }: { s: Snapshot | null; activeIds: Set<string> }) {
  const visits = s?.pageVisitsToday
  const max = Math.max(1, ...BUILDINGS.map((b) => visits?.[b.id] ?? 0))
  const height = (id: PageId) => MIN_H + ((visits?.[id] ?? 0) / max) * MAX_EXTRA
  const busiest = busiestPage(s)

  const here = new Map<PageId | 'gate', LiveUser[]>()
  for (const u of s?.onlineUsers ?? []) here.set(u.page, [...(here.get(u.page) ?? []), u])

  // Where each drone hovers: beside the roof for the first two, above for more.
  const drones = [...here].flatMap(([page, users]) => {
    const b = page === 'gate' ? null : BUILDINGS.find((x) => x.id === page)!
    const base = b ? iso(b.i, b.j) : GATE_XY
    const top = b ? base.y - height(b.id) : base.y - 30
    return users.slice(0, 5).map((u, k) => {
      const side = k % 2 ? 1 : -1
      const pos =
        k < 2
          ? { x: base.x + side * (W + 30), y: top - 8 }
          : { x: base.x + side * 26 * (k > 2 ? 1 : 0), y: top - 58 - Math.floor((k - 2) / 2) * 52 }
      // A tall back-row tower must not push its drones out of the card.
      return { u, x: pos.x, y: Math.max(DRONE_MIN_Y, pos.y) }
    })
  })

  // Painter's order: rows further back first.
  const order = [...BUILDINGS].sort((a, b) => a.i + a.j - (b.i + b.j))

  return (
    <div className="mc-city" style={{ width: CITY_W, height: CITY_H }}>
      <Ground />
      <Gate count={s?.websiteNow ?? 0} />
      {order.map((b, n) => {
        const p = iso(b.i, b.j)
        const people = here.get(b.id)?.length ?? 0
        return (
          <Building
            key={b.id}
            x={p.x}
            y={p.y}
            h={height(b.id)}
            people={people}
            busiest={busiest === b.id}
            delay={n * 0.08}
          />
        )
      })}
      {BUILDINGS.map((b) => {
        const p = iso(b.i, b.j)
        return (
          <BuildingChip
            key={b.id}
            x={p.x}
            y={p.y}
            h={height(b.id)}
            name={b.name}
            people={here.get(b.id)?.length ?? 0}
            visits={visits?.[b.id] ?? 0}
          />
        )
      })}
      <Legend />
      <AnimatePresence>
        {drones.map(({ u, x, y }) => (
          <Drone key={u.id} user={u} x={x} y={y} active={activeIds.has(u.id)} />
        ))}
      </AnimatePresence>
    </div>
  )
}

/** How to read the map, for anyone walking past the screen. */
function Legend() {
  return (
    <div className="mc-legend" aria-hidden="true">
      <div className="mc-legend-title">How to read the map</div>
      <div>
        <span className="mc-legend-bldg" /> Each building is a page of the app
      </div>
      <div>
        <span className="mc-legend-tall" /> Taller means more visits today
      </div>
      <div>
        <span className="mc-legend-drone" /> A bubble is one person, right now
      </div>
    </div>
  )
}

function Ground() {
  const r = 1.5
  const pts = [iso(-r, -r), iso(r, -r), iso(r, r), iso(-r, r)].map((p) => `${p.x},${p.y}`).join(' ')
  const roads = [-0.5, 0.5].flatMap((k) => [
    [iso(k, -r), iso(k, r)],
    [iso(-r, k), iso(r, k)],
  ])
  return (
    <svg className="mc-ground" width={CITY_W} height={CITY_H} aria-hidden="true">
      <polygon points={pts} className="mc-ground-fill" />
      {roads.map(([a, b], i) => (
        <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="mc-road" />
      ))}
    </svg>
  )
}

function Gate({ count }: { count: number }) {
  return (
    <div className="mc-gate" style={{ left: GATE_XY.x, top: GATE_XY.y }}>
      <span className="mc-gate-plaza" />
      <span className="mc-gate-ring" />
      <span className="mc-gate-core" />
      <span className="mc-chip mc-gate-label">
        Website · {count} {count === 1 ? 'visitor' : 'visitors'}
      </span>
    </div>
  )
}

function Building({
  x,
  y,
  h,
  people,
  busiest,
  delay,
}: {
  x: number
  y: number
  h: number
  people: number
  busiest: boolean
  delay: number
}) {
  const glow = Math.min(1, 0.25 + people * 0.2)

  return (
    <motion.div
      className={`mc-building${busiest ? ' busiest' : ''}`}
      style={{ left: x, top: y, ['--h' as string]: `${h}px`, ['--glow' as string]: glow, ['--w' as string]: `${W}px` }}
      initial={{ scaleY: 0, opacity: 0 }}
      animate={{ scaleY: 1, opacity: 1 }}
      transition={{ ...SPRING, delay }}
    >
      <span className="mc-wall left">
        <span className="mc-windows" />
      </span>
      <span className="mc-wall right">
        <span className="mc-windows" />
      </span>
      <span className="mc-roof" />
    </motion.div>
  )
}

/** Drawn above every building, so a front tower never hides a back label. */
function BuildingChip({
  x,
  y,
  h,
  name,
  people,
  visits,
}: {
  x: number
  y: number
  h: number
  name: string
  people: number
  visits: number
}) {
  // The chip flashes whenever someone new walks in.
  const [flash, setFlash] = useState(0)
  const prev = useRef(people)
  useEffect(() => {
    if (people > prev.current) setFlash((f) => f + 1)
    prev.current = people
  }, [people])

  return (
    <span
      className="mc-chip mc-building-chip"
      style={{ left: x, top: y - h - W / 2 - 30 }}
      title={`${name}: ${people} here now · ${visits.toLocaleString('en-US')} visits today`}
    >
      {name}
      <span className={`mc-chip-count${people ? ' on' : ''}`}>{people}</span>
      {flash > 0 && <span key={flash} className="mc-chip-flash" />}
    </span>
  )
}

function Drone({ user, x, y, active }: { user: LiveUser; x: number; y: number; active: boolean }) {
  const Icon = ICONS[user.icon]
  return (
    <motion.div
      className={`mc-drone${active ? ' active' : ''}`}
      initial={{ x: GATE_XY.x, y: GATE_XY.y, opacity: 0 }}
      animate={{ x, y, opacity: 1 }}
      exit={{ x: GATE_XY.x, y: GATE_XY.y, opacity: 0, transition: { duration: 1.8, ease: 'easeInOut' } }}
      transition={{ duration: 1.8, ease: 'easeInOut' }}
    >
      <div className="mc-drone-bob">
        <span className="mc-rotor left" />
        <span className="mc-rotor right" />
        <span className="mc-drone-body">{initials(user.name)}</span>
        <span className="mc-drone-badge">
          <Icon size={13} strokeWidth={2} />
        </span>
        <span className="mc-drone-tag">
          <strong>{user.name.split(' ')[0]}</strong> · {user.action}
        </span>
      </div>
    </motion.div>
  )
}
