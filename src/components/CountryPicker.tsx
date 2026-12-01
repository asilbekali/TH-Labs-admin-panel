import { useEffect, useMemo, useRef, useState } from 'react'

/** ISO 3166-1 alpha-2. Names come from Intl.DisplayNames, so none are hardcoded. */
const CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
  'UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ')

/** Shown first: home market and neighbours. */
const PINNED = ['UZ', 'KZ', 'KG', 'TJ', 'TM', 'RU', 'TR', 'AE']

/** "UZ" → 🇺🇿, built from regional-indicator letters. */
function flagOf(code: string): string {
  return code
    .toUpperCase()
    .replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
}

interface Country {
  code: string
  name: string
}

function useCountries(): Country[] {
  return useMemo(() => {
    let names: Intl.DisplayNames | null = null
    try {
      names = new Intl.DisplayNames(['en'], { type: 'region' })
    } catch {
      names = null
    }
    const all = CODES.map((code) => ({ code, name: names?.of(code) ?? code }))
    const pinned = PINNED.map((c) => all.find((x) => x.code === c)!).filter(Boolean)
    const rest = all
      .filter((c) => !PINNED.includes(c.code))
      .sort((a, b) => a.name.localeCompare(b.name))
    return [...pinned, ...rest]
  }, [])
}

/**
 * Searchable, scrollable country select with flags. Value is the ISO code the
 * API stores (`country`, default "UZ").
 */
export function CountryPicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const countries = useCountries()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const selected = countries.find((c) => c.code === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return countries
    return countries.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q)
  }, [countries, query])

  // Close on an outside click.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Keep the highlighted row in view while arrowing through the list.
  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [active, open])

  function pick(code: string) {
    onChange(code)
    setOpen(false)
    setQuery('')
  }

  function openList() {
    setOpen(true)
    setQuery('')
    const i = countries.findIndex((c) => c.code === value)
    setActive(Math.max(i, 0))
  }

  return (
    <div className="country-picker" ref={rootRef}>
      {open ? (
        <input
          className="input"
          autoFocus
          placeholder="Search country…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, filtered.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter') {
              // Inside a form: pick instead of submitting it.
              e.preventDefault()
              if (filtered[active]) pick(filtered[active].code)
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              setOpen(false)
            }
          }}
        />
      ) : (
        <button type="button" className="select country-current" onClick={openList} aria-haspopup="listbox">
          <span className="country-flag">{selected ? flagOf(selected.code) : '🏳️'}</span>
          <span className="truncate">{selected ? selected.name : 'Choose a country'}</span>
          <span className="text-faint mono" style={{ marginLeft: 'auto' }}>
            {value || ''}
          </span>
        </button>
      )}

      {open && (
        <ul className="country-list" role="listbox" ref={listRef}>
          {filtered.map((c, i) => (
            <li
              key={c.code}
              role="option"
              aria-selected={c.code === value}
              className={`country-option${i === active ? ' active' : ''}${c.code === value ? ' selected' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(c.code)
              }}
            >
              <span className="country-flag">{flagOf(c.code)}</span>
              <span className="truncate">{c.name}</span>
              <span className="text-faint mono" style={{ marginLeft: 'auto' }}>
                {c.code}
              </span>
            </li>
          ))}
          {!filtered.length && <li className="country-empty">No country matches “{query}”</li>}
        </ul>
      )}
    </div>
  )
}
