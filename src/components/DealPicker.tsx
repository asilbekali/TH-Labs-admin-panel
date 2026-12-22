import type { ReactNode } from 'react'
import type { OrgProduct } from '../lib/types'
import { PRODUCT_LABEL } from '../lib/b2b'
import { Badge } from './ui'

/** "What is the deal for?" as three answers, stored as the list of products. */
const CHOICES: { id: string; products: OrgProduct[]; title: string; text: string }[] = [
  { id: 'dub', products: ['AI_DUBBING'], title: 'AI dubbing', text: 'Dubbing videos on th-labs.uz' },
  { id: 'live', products: ['REALTIME'], title: 'Real-time dubbing', text: 'Live calls and lectures, in the Chrome extension' },
  { id: 'both', products: ['REALTIME', 'AI_DUBBING'], title: 'Both', text: 'Two products, each with its own price' },
]

const same = (a: OrgProduct[] | null, b: OrgProduct[]) => !!a && a.length === b.length && b.every((p) => a.includes(p))

export function DealPicker({
  value,
  onChange,
  locked,
}: {
  /** Null until someone answers: the question has no default on purpose. */
  value: OrgProduct[] | null
  onChange: (products: OrgProduct[]) => void
  /** Products that may not be taken away (ADMIN on an open company). */
  locked?: OrgProduct[]
}) {
  return (
    <div className="deal-picker" role="radiogroup" aria-label="What is the deal for?">
      {CHOICES.map((c) => {
        const on = same(value, c.products)
        const blocked = !on && !!locked?.some((p) => !c.products.includes(p))
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            className={`deal-choice${on ? ' on' : ''}`}
            disabled={blocked}
            title={blocked ? 'Only a super admin can remove a product' : undefined}
            onClick={() => onChange(c.products)}
          >
            <span className="deal-dot" aria-hidden />
            <span>
              <strong>{c.title}</strong>
              <small>{c.text}</small>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** The products as badges; both kinds always look the same everywhere. */
export function ProductBadges({ products, empty }: { products: OrgProduct[]; empty?: ReactNode }) {
  if (!products.length) return <>{empty ?? null}</>
  return (
    <span className="product-badges">
      {products.map((p) => (
        <Badge key={p} tone={p === 'AI_DUBBING' ? 'violet' : 'blue'}>
          {PRODUCT_LABEL[p]}
        </Badge>
      ))}
    </span>
  )
}
