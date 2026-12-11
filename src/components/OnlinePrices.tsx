import { useEffect, useState } from 'react'
import { useI18n } from '../context/I18nContext'
import { formatINR, storeSearchLinks } from '../lib/prices'

interface Offer {
  title: string
  price: number
  url: string
}
interface StoreResult {
  store: 'Flipkart'
  searchUrl: string
  offers: Offer[]
  error?: string
}

// Results already fetched this session, so reopening an item is instant.
const cache = new Map<string, StoreResult[]>()

/**
 * Live Flipkart prices for an item, read by the /api/compare route, and a
 * button to Amazon's search page (Amazon blocks automated price checks).
 */
export function OnlinePrices({ query, delay = 0 }: { query: string; delay?: number }) {
  const { t } = useI18n()
  const q = query.trim().toLowerCase()
  // The answer for one query; while it is for another query, we are loading.
  const [answer, setAnswer] = useState<{ q: string; results: StoreResult[] | null } | null>(null)

  useEffect(() => {
    if (!q || cache.has(q)) return
    const ctrl = new AbortController()
    // Wait for typing to pause before asking the stores.
    const timer = setTimeout(() => {
      fetch(`/api/compare?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: { results: StoreResult[] }) => {
          if (data.results.some((r) => r.offers.length > 0)) cache.set(q, data.results)
          setAnswer({ q, results: data.results })
        })
        .catch((e: Error) => {
          if (e.name !== 'AbortError') setAnswer({ q, results: null })
        })
    }, delay)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [q, delay])

  const results = cache.get(q) ?? (answer?.q === q ? answer.results : undefined)

  if (!q) return null
  const amazon = storeSearchLinks(query).find((l) => l.store === 'Amazon')!

  return (
    <div className="grid gap-3">
      {results === undefined && <p className="text-sm text-slate-500">{t('checkingOnlinePrices')}</p>}
      {results === null && <p className="text-sm text-slate-500">{t('onlinePricesFailed')}</p>}
      {/* Older cached answers may still carry an Amazon entry; show Flipkart only. */}
      {results?.filter((r) => r.store === 'Flipkart').map((r) => (
        <div key={r.store} className="card p-3">
          <span className="mb-1 block font-semibold">{r.store}</span>
          {r.offers.length === 0 ? (
            <p className="text-sm text-slate-500">
              {r.error === 'no-results' ? t('noOnlineResults') : t('storeUnavailable')}{' '}
              <a href={r.searchUrl} target="_blank" rel="noopener noreferrer" className="text-brand-700">
                {t('searchOnStore', { store: r.store })}
              </a>
            </p>
          ) : (
            <ul className="grid gap-1">
              {r.offers.map((o) => (
                <li key={o.url || o.title}>
                  <a
                    href={o.url || r.searchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-baseline justify-between gap-3 text-sm"
                  >
                    <span className="line-clamp-2 min-w-0 text-slate-700 dark:text-slate-200">{o.title}</span>
                    <span className="shrink-0 font-bold text-brand-700 dark:text-brand-400">{formatINR(o.price)}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <a href={amazon.url} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full">
        {t('checkOnAmazon')} ↗
      </a>
    </div>
  )
}
