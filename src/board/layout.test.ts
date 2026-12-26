import { describe, expect, it } from 'vitest'

import { clean, compact, COLS, firstFree, same, settle, type Placed } from './layout'

const p = (id: string, x: number, y: number, w: number, h: number): Placed => ({ id, x, y, w, h })
const at = (l: Placed[], id: string) => l.find((i) => i.id === id)!
const overlap = (l: Placed[]) => l.some((a) => l.some((b) => a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))
const board = [p('hero', 0, 0, 6, 4), p('k1', 6, 0, 3, 2), p('k2', 9, 0, 3, 2), p('k3', 6, 2, 3, 2), p('k4', 9, 2, 3, 2), p('table', 0, 4, 8, 7), p('dark', 8, 4, 4, 7)]

describe('widget board', () => {
  it('swaps sides: the table steps right when the dark card goes left', () => {
    const l = settle(board, { ...at(board, 'dark'), x: 0 })
    expect(at(l, 'dark')).toMatchObject({ x: 0, y: 4 })
    expect(at(l, 'table')).toMatchObject({ x: 4, y: 4 })
    expect(at(l, 'hero')).toEqual(at(board, 'hero'))
  })
  it('makes room for a new card and closes the gap when it leaves', () => {
    const l = settle(board, p('new', 0, 4, 12, 3))
    expect(at(l, 'new').y).toBe(4)
    expect(at(l, 'table').y).toBe(7)
    expect(same(compact(l.filter((i) => i.id !== 'new')), board)).toBe(true)
  })
  it('never overlaps and never leaves the board, wherever a card goes', () => {
    for (const held of board) {
      for (let y = 0; y < 14; y++) for (let x = 0; x <= COLS - held.w; x++) {
        const l = settle(board, { ...held, x, y })
        expect(l).toHaveLength(board.length)
        expect(overlap(l)).toBe(false)
        expect(l.every((i) => i.x >= 0 && i.x + i.w <= COLS && i.y >= 0)).toBe(true)
      }
    }
  })
  it('puts a clicked widget into the first hole', () => {
    expect(firstFree(board.filter((i) => i.id !== 'k3'), 3, 2)).toEqual({ x: 6, y: 2 })
    expect(firstFree(board, 4, 2)).toEqual({ x: 0, y: 11 })
  })
  it('repairs a saved layout: unknown, broken, repeated and too small cards', () => {
    const l = clean([p('hero', 0, 0, 1, 1), p('gone', 0, 0, 3, 3), { id: 'k1' }, p('hero', 5, 5, 2, 2), p('k2', 11, 0, 3, 2)], (id) => (id === 'gone' ? null : { minW: 3, minH: 2 }))!
    expect(l.map((i) => i.id).sort()).toEqual(['hero', 'k2'])
    expect(at(l, 'hero')).toMatchObject({ w: 3, h: 2 })
    expect(at(l, 'k2').x).toBe(9)
    expect(clean('x', () => null)).toBeNull()
  })

  it('pushes the rest down instead of sending a big card to the end', () => {
    const board: Placed[] = [
      { id: 'big', x: 0, y: 0, w: 6, h: 4 },
      { id: 'a', x: 6, y: 0, w: 6, h: 4 },
      { id: 'list', x: 0, y: 4, w: 12, h: 9 },
    ]
    const out = settle([...board, { id: 'new', x: 0, y: 13, w: 3, h: 2 }], { id: 'new', x: 0, y: 0, w: 3, h: 2 })
    expect(out.find((i) => i.id === 'big')).toMatchObject({ x: 0, y: 2 })
    expect(out.find((i) => i.id === 'list')).toMatchObject({ x: 0, y: 6 })
  })
})
