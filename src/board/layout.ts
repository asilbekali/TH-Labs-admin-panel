// The rules of a widget board: 12 columns, any number of rows, nothing ever
// overlaps, and cards float up into empty space. Pure functions, no React.

export const COLS = 12

export interface Placed {
  id: string
  x: number
  y: number
  w: number
  h: number
}

const hits = (a: Placed, b: Placed) => a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const free = (a: Placed, others: Placed[]) => !others.some((o) => hits(a, o))
const byPosition = (a: Placed, b: Placed) => a.y - b.y || a.x - b.x
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Every card moves up until it touches another card or the top. */
export function compact(items: Placed[]): Placed[] {
  const done: Placed[] = []
  for (const it of [...items].sort(byPosition)) {
    let y = it.y
    while (y > 0 && free({ ...it, y: y - 1 }, done)) y--
    // Bad saved data could overlap: then move down instead.
    while (!free({ ...it, y }, done)) y++
    done.push({ ...it, y })
  }
  return done
}

/**
 * The board while `held` sits at a new place or size. The cards under it step
 * aside to a free spot close by (left, right or down). When there is none,
 * they go right below and push what is there down, so no card ends up far away.
 */
export function settle(items: Placed[], held: Placed): Placed[] {
  const pinned: Placed[] = [held]
  let resting: Placed[] = []
  const moving: Placed[] = []
  for (const it of items.filter((i) => i.id !== held.id).sort(byPosition)) (free(it, pinned) ? resting : moving).push(it)
  const rows = Math.max(0, ...items.map((i) => i.y + i.h), held.y + held.h)
  while (moving.length) {
    const it = moving.shift()!
    const placed = [...pinned, ...resting]
    let best: Placed | null = null
    // Further than this is not "aside" any more.
    let bestCost = 2 * (it.h + held.h) + 1
    for (let y = 0; y <= rows + it.h; y++) {
      for (let x = 0; x <= COLS - it.w; x++) {
        const cost = Math.abs(y - it.y) * 2 + Math.abs(x - it.x)
        if (cost < bestCost && free({ ...it, x, y }, placed)) {
          best = { ...it, x, y }
          bestCost = cost
        }
      }
    }
    if (!best) {
      best = { ...it }
      while (!free(best, pinned)) best = { ...best, y: best.y + 1 }
      const pushed = best
      moving.push(...resting.filter((r) => hits(r, pushed)))
      resting = resting.filter((r) => !hits(r, pushed))
      moving.sort(byPosition)
    }
    // Settled for good, so this always ends.
    pinned.push(best)
  }
  return compact([...pinned, ...resting])
}

/** The first empty place a new card fits, reading like a page. */
export function firstFree(items: Placed[], w: number, h: number): { x: number; y: number } {
  const rows = Math.max(0, ...items.map((i) => i.y + i.h))
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= COLS - w; x++) if (free({ id: '', x, y, w, h }, items)) return { x, y }
  }
  return { x: 0, y: rows }
}

export interface Limits {
  minW: number
  minH: number
  maxH?: number
}

/** Saved layouts outlive the code: drop unknown cards, keep every card inside its limits. */
export function clean(items: unknown, limits: (id: string) => Limits | null): Placed[] | null {
  if (!Array.isArray(items)) return null
  const seen = new Set<string>()
  const out: Placed[] = []
  for (const raw of items as Partial<Placed>[]) {
    if (!raw || typeof raw.id !== 'string' || seen.has(raw.id)) continue
    const l = limits(raw.id)
    if (!l || ![raw.x, raw.y, raw.w, raw.h].every((n) => Number.isInteger(n))) continue
    seen.add(raw.id)
    const w = clamp(raw.w!, l.minW, COLS)
    out.push({ id: raw.id, w, h: clamp(raw.h!, l.minH, l.maxH ?? 40), x: clamp(raw.x!, 0, COLS - w), y: Math.max(0, raw.y!) })
  }
  return compact(out)
}

export const same = (a: Placed[], b: Placed[]) => {
  const key = (l: Placed[]) => [...l].sort((p, q) => p.id.localeCompare(q.id)).map((i) => [i.id, i.x, i.y, i.w, i.h].join()).join('|')
  return key(a) === key(b)
}

export const rowsOf = (items: Placed[]) => Math.max(0, ...items.map((i) => i.y + i.h))
