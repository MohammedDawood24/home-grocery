import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PriceChart } from '../components/PriceChart'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { formatINR, storeSearchLinks } from '../lib/prices'
import type { PriceEntry } from '../lib/types-bill'
import { getPriceHistory, watchPriceBook } from '../services/purchases'

export function PricesPage() {
  const { home } = useActiveHome()
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const [priceBook, setPriceBook] = useState<Record<string, { name: string; lastPrice: PriceEntry }>>({})
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [historyCache, setHistoryCache] = useState<Record<string, PriceEntry[]>>({})

  useEffect(() => watchPriceBook(home.id, setPriceBook, () => {}), [home.id])

  const links = q.trim() ? storeSearchLinks(q) : []
  const matchingPrices = q.trim()
    ? Object.values(priceBook).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
    : []

  const bookEntries = Object.entries(priceBook).sort(([, a], [, b]) => a.name.localeCompare(b.name))

  const toggleHistory = async (key: string) => {
    if (expandedKey === key) { setExpandedKey(null); return }
    setExpandedKey(key)
    if (!historyCache[key]) {
      const h = await getPriceHistory(home.id, key)
      setHistoryCache((c) => ({ ...c, [key]: h }))
    }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">{t('pricesTitle')}</h1>
      <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">{t('pricesSubtitle')}</p>
      <input
        className="input"
        type="search"
        placeholder="Aashirvaad atta 5 kg"
        aria-label={t('searchProduct')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="mt-4 grid gap-3">
        {matchingPrices.map((p) => (
          <div key={p.name} className="card">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{p.name}</span>
              <span className="text-lg font-bold text-brand-700 dark:text-brand-400">{formatINR(p.lastPrice.unitPrice)}/{p.lastPrice.unit}</span>
            </div>
            <p className="text-xs text-slate-500">
              {p.lastPrice.storeName} · {p.lastPrice.date}
            </p>
          </div>
        ))}
        {links.map((s) => (
          <a key={s.store} href={s.url} target="_blank" rel="noopener noreferrer" className="card flex items-center justify-between">
            <span className="font-semibold">{t('searchStore', { store: s.store })}</span>
            <span aria-hidden className="text-brand-700">↗</span>
          </a>
        ))}
      </div>

      {bookEntries.length > 0 && !q.trim() && (
        <section className="mt-6">
          <h2 className="mb-1 font-semibold">{t('priceBook')}</h2>
          <p className="mb-2 text-xs text-slate-400">{t('tapForTrend')}</p>
          <ul className="grid gap-2">
            {bookEntries.map(([key, p]) => (
              <li key={key} className="card py-2">
                <button className="flex w-full items-center justify-between text-left" onClick={() => toggleHistory(key)}>
                  <div>
                    <span className="font-medium">{p.name}</span>
                    <p className="text-xs text-slate-500">{p.lastPrice.storeName} · {p.lastPrice.date}</p>
                  </div>
                  <span className="font-semibold text-brand-700 dark:text-brand-400">
                    {formatINR(p.lastPrice.unitPrice)}/{p.lastPrice.unit}
                  </span>
                </button>
                {expandedKey === key && historyCache[key] && (
                  <PriceChart entries={historyCache[key]} itemName={p.name} />
                )}
                {expandedKey === key && !historyCache[key] && (
                  <div className="mt-2 flex justify-center">
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {bookEntries.length === 0 && (
        <div className="card mt-6 border-dashed text-center text-sm text-slate-500">
          <p>{t('noOfflinePrices')}</p>
          <Link to="/bills" className="text-brand-700 underline dark:text-brand-400">{t('uploadBillLink')}</Link> {t('uploadBillToStart')}
        </div>
      )}
    </div>
  )
}
