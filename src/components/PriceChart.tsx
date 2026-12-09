import { formatINR } from '../lib/prices'
import type { PriceEntry } from '../lib/types-bill'

interface Props {
  entries: PriceEntry[]
  itemName: string
}

export function PriceChart({ entries, itemName }: Props) {
  if (entries.length < 2) return null

  const prices = entries.map((e) => e.unitPrice)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const range = max - min || 1

  const w = 300
  const h = 120
  const px = 32
  const py = 16
  const plotW = w - px * 2
  const plotH = h - py * 2

  const points = entries.map((e, i) => ({
    x: px + (i / (entries.length - 1)) * plotW,
    y: py + plotH - ((e.unitPrice - min) / range) * plotH,
    entry: e,
  }))

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ')

  return (
    <div className="mt-3">
      <p className="mb-1 text-xs font-medium text-slate-500">{itemName}</p>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={`Price trend for ${itemName}`}>
        <line x1={px} y1={py} x2={px} y2={h - py} stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1" />
        <line x1={px} y1={h - py} x2={w - px} y2={h - py} stroke="currentColor" className="text-slate-200 dark:text-slate-700" strokeWidth="1" />

        <text x={px - 4} y={py + 4} textAnchor="end" className="fill-slate-400 text-[8px]">{formatINR(max)}</text>
        <text x={px - 4} y={h - py + 4} textAnchor="end" className="fill-slate-400 text-[8px]">{formatINR(min)}</text>

        <polyline points={polyline} fill="none" stroke="currentColor" className="text-brand-600 dark:text-brand-400" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="3" className="fill-brand-600 dark:fill-brand-400" />
            <title>{`${p.entry.date}: ${formatINR(p.entry.unitPrice)} @ ${p.entry.storeName}`}</title>
          </g>
        ))}

        <text x={px} y={h - 2} className="fill-slate-400 text-[7px]">{entries[0].date}</text>
        <text x={w - px} y={h - 2} textAnchor="end" className="fill-slate-400 text-[7px]">{entries[entries.length - 1].date}</text>
      </svg>
    </div>
  )
}
