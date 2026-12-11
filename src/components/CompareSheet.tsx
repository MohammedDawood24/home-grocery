import { useI18n } from '../context/I18nContext'
import { compareQuery, findPrice, formatINR, storeSearchLinks, type PriceBook } from '../lib/prices'
import type { Item } from '../lib/types'
import { Sheet } from './Sheet'

interface Props {
  item: Item | null
  priceBook: PriceBook
  open: boolean
  onClose: () => void
}

export function CompareSheet({ item, priceBook, open, onClose }: Props) {
  const { t } = useI18n()
  const query = item ? compareQuery(item) : ''
  const match = item ? findPrice(priceBook, item.name, item.note) : null

  return (
    <Sheet open={open} title={`Compare: ${query}`} onClose={onClose}>
      <div className="grid gap-3">
        {match ? (
          <div className="card">
            <span className="block font-semibold text-slate-700 dark:text-slate-200">{t('lastPaidOffline')}</span>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-sm text-slate-500">
                {match.name} · {match.lastPrice.storeName} · {match.lastPrice.date}
              </span>
              <span className="shrink-0 font-bold text-brand-700 dark:text-brand-400">
                {formatINR(match.lastPrice.unitPrice)}
                {match.lastPrice.unit ? `/${match.lastPrice.unit}` : ''}
              </span>
            </div>
          </div>
        ) : (
          <div className="card border-dashed text-sm text-slate-500">
            <span className="block font-semibold text-slate-700 dark:text-slate-200">{t('lastPaidOffline')}</span>
            {t('noPriceRecorded')}
          </div>
        )}
        {storeSearchLinks(query).map((s) => (
          <a key={s.store} href={s.url} target="_blank" rel="noopener noreferrer" className="card flex items-center justify-between">
            <span>
              <span className="block font-semibold">{s.store}</span>
              <span className="text-sm text-slate-500">{t('searchResultsNewTab')}</span>
            </span>
            <span aria-hidden className="text-brand-700">↗</span>
          </a>
        ))}
      </div>
    </Sheet>
  )
}
