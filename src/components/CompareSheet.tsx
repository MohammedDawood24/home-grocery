import { useEffect, useState } from 'react'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { formatINR, storeSearchLinks } from '../lib/prices'
import type { PriceEntry } from '../lib/types-bill'
import { watchPriceBook } from '../services/purchases'
import { Sheet } from './Sheet'

interface Props {
  query: string
  open: boolean
  onClose: () => void
}

export function CompareSheet({ query, open, onClose }: Props) {
  const { home } = useActiveHome()
  const { t } = useI18n()
  const [priceBook, setPriceBook] = useState<Record<string, { name: string; lastPrice: PriceEntry }>>({})

  useEffect(() => watchPriceBook(home.id, setPriceBook, () => {}), [home.id])

  const q = query.toLowerCase()
  const match = Object.values(priceBook).find((p) => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()))

  return (
    <Sheet open={open} title={`Compare: ${query}`} onClose={onClose}>
      <div className="grid gap-3">
        {storeSearchLinks(query).map((s) => (
          <a key={s.store} href={s.url} target="_blank" rel="noopener noreferrer" className="card flex items-center justify-between">
            <span>
              <span className="block font-semibold">{s.store}</span>
              <span className="text-sm text-slate-500">{t('searchResultsNewTab')}</span>
            </span>
            <span aria-hidden className="text-brand-700">↗</span>
          </a>
        ))}
        {match ? (
          <div className="card">
            <span className="block font-semibold text-slate-700 dark:text-slate-200">{t('lastPaidOffline')}</span>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-sm text-slate-500">{match.lastPrice.storeName} · {match.lastPrice.date}</span>
              <span className="font-bold text-brand-700 dark:text-brand-400">{formatINR(match.lastPrice.unitPrice)}/{match.lastPrice.unit}</span>
            </div>
          </div>
        ) : (
          <div className="card border-dashed text-sm text-slate-500">
            <span className="block font-semibold text-slate-700 dark:text-slate-200">{t('lastPaidOffline')}</span>
            {t('noPriceRecorded')}
          </div>
        )}
      </div>
    </Sheet>
  )
}
