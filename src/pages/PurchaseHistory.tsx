import { useEffect, useState } from 'react'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { formatINR } from '../lib/prices'
import type { Purchase } from '../lib/types-bill'
import { watchPurchases } from '../services/purchases'

export function PurchaseHistory() {
  const { home } = useActiveHome()
  const { t } = useI18n()
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    return watchPurchases(
      home.id,
      (p) => { setPurchases(p); setLoading(false) },
      () => setLoading(false),
    )
  }, [home.id])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{t('purchaseHistory')}</h1>

      {purchases.length === 0 ? (
        <div className="card py-8 text-center text-slate-500">
          <p>{t('noPurchasesYet')}</p>
          <p className="mt-1 text-sm">{t('noPurchasesDesc')}</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {t('totalPurchases', { count: String(purchases.length) })}
          </p>
          <ul className="grid gap-3">
            {purchases.map((p) => {
              const isOpen = expanded === p.id
              return (
                <li key={p.id} className="card">
                  <button
                    className="flex w-full items-center justify-between gap-2 text-left"
                    onClick={() => setExpanded(isOpen ? null : p.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{p.storeName}</span>
                        <span className="text-xs text-slate-400">{p.date}</span>
                      </div>
                      <div className="text-sm text-slate-500">
                        {t('itemCount', { count: String(p.items.length) })} &middot; {formatINR(p.total)}
                      </div>
                    </div>
                    <span className="text-slate-400">{isOpen ? '▲' : '▼'}</span>
                  </button>

                  {isOpen && (
                    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <ul className="grid gap-2 text-sm">
                        {p.items.map((item, idx) => (
                          <li key={idx} className="flex justify-between">
                            <span>
                              {item.name}
                              <span className="ml-1 text-slate-400">
                                {item.quantity} {item.unit} @ {formatINR(item.unitPrice)}
                              </span>
                            </span>
                            <span className="font-medium">{formatINR(item.lineTotal)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 font-semibold dark:border-slate-800">
                        <span>{t('total')}</span>
                        <span>{formatINR(p.total)}</span>
                      </div>
                      <p className="mt-2 text-xs text-slate-400">
                        {t('uploadedBy', { name: p.uploadedBy.name })}
                      </p>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
