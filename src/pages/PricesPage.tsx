import { useState } from 'react'
import { storeSearchLinks } from '../lib/prices'

export function PricesPage() {
  const [q, setQ] = useState('')
  const links = q.trim() ? storeSearchLinks(q) : []

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Prices</h1>
      <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">Check Amazon and Flipkart before you buy.</p>
      <input
        className="input"
        type="search"
        placeholder="Aashirvaad atta 5 kg"
        aria-label="Search a product"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="mt-4 grid gap-3">
        {links.map((s) => (
          <a key={s.store} href={s.url} target="_blank" rel="noopener noreferrer" className="card flex items-center justify-between">
            <span className="font-semibold">Search {s.store}</span>
            <span aria-hidden className="text-brand-700">
              ↗
            </span>
          </a>
        ))}
      </div>
      <div className="card mt-6 border-dashed text-sm text-slate-500">
        <p className="font-semibold text-slate-700 dark:text-slate-200">Coming next</p>
        <ul className="mt-1 list-disc pl-5">
          <li>Upload SPAR and DMart bills to build your price book</li>
          <li>Last price paid offline beside Amazon and Flipkart</li>
          <li>Live prices and price per kg once affiliate APIs are approved</li>
        </ul>
      </div>
    </div>
  )
}
