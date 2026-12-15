import { useEffect, useRef, useState } from 'react'

export interface Delta {
  id: number
  d: number
}

let deltaId = 0

/** Every rise of `value` after the first, kept for `ms` so it can float away. */
export function useDeltas(value: number | null, ms = 1_800) {
  const [list, setList] = useState<Delta[]>([])
  const prev = useRef(value)
  useEffect(() => {
    const p = prev.current
    prev.current = value
    if (p == null || value == null || value <= p) return
    const item = { id: ++deltaId, d: value - p }
    setList((l) => [...l.slice(-3), item])
    const t = setTimeout(() => setList((l) => l.filter((x) => x.id !== item.id)), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return list
}
