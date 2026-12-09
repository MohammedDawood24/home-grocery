import { storeSearchLinks } from '../lib/prices'
import { Sheet } from './Sheet'

interface Props {
  query: string
  open: boolean
  onClose: () => void
}

/**
 * MVP Compare: opens Amazon and Flipkart search for the item. Live prices and
 * the last price paid offline (from uploaded bills) come in later phases.
 */
export function CompareSheet({ query, open, onClose }: Props) {
  return (
    <Sheet open={open} title={`Compare: ${query}`} onClose={onClose}>
      <div className="grid gap-3">
        {storeSearchLinks(query).map((s) => (
          <a key={s.store} href={s.url} target="_blank" rel="noopener noreferrer" className="card flex items-center justify-between">
            <span>
              <span className="block font-semibold">{s.store}</span>
              <span className="text-sm text-slate-500">Search results open in a new tab</span>
            </span>
            <span aria-hidden className="text-brand-700">
              ↗
            </span>
          </a>
        ))}
        <div className="card border-dashed text-sm text-slate-500">
          <span className="block font-semibold text-slate-700 dark:text-slate-200">Last paid offline</span>
          No bills yet. Uploading SPAR or DMart bills to fill this in is coming next.
        </div>
      </div>
    </Sheet>
  )
}
