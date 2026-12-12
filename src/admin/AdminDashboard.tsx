import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { formatINR } from '../lib/prices'
import { loadReport, type Ranked, type Report } from './reports'

const num = new Intl.NumberFormat('en-IN')
const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })
const timeFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export function AdminDashboard({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(() => {
    setLoading(true)
    setError(null)
    loadReport()
      .then(setReport)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(refresh, [refresh])

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <div className="min-w-0 flex-1">
            <h1 className="font-bold">GharList Admin</h1>
            <p className="truncate text-xs text-slate-500">{email}</p>
          </div>
          <button className="btn-secondary min-h-10 text-sm" onClick={refresh} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
          <button className="btn-secondary min-h-10 text-sm" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6">
        {error && (
          <div className="card border-red-300 text-sm text-red-700 dark:border-red-900 dark:text-red-400">
            Could not load reports: {error}
            <p className="mt-1 text-xs text-slate-500">
              If this says "Missing or insufficient permissions", deploy the latest firestore.rules.
            </p>
          </div>
        )}
        {!report && loading && <p className="text-center text-slate-500">Crunching numbers…</p>}
        {report && <ReportView r={report} />}
      </main>
    </div>
  )
}

function ReportView({ r }: { r: Report }) {
  const t = r.totals
  const avgBill = t.bills ? t.spend / t.bills : 0
  return (
    <>
      <p className="text-xs text-slate-500">Updated {timeFmt.format(r.generatedAt)}</p>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <Stat label="Homes" value={num.format(t.homes)} />
        <Stat label="Users" value={num.format(t.users)} hint="Unique members across homes" />
        <Stat label="Lists" value={num.format(t.lists)} />
        <Stat label="List items" value={num.format(t.items)} />
        <Stat label="Bills uploaded" value={num.format(t.bills)} />
        <Stat label="Spend on bills" value={formatINR(t.spend)} hint={t.bills ? `Avg ${formatINR(avgBill)} per bill` : undefined} />
        <Stat label="Favorites saved" value={num.format(t.favorites)} />
        <Stat label="Price book entries" value={num.format(t.pricedItems)} hint="Per-home prices from bills" />
        <Stat label="Shared prices" value={num.format(t.sharedPrices)} hint={`Across ${num.format(t.pincodes)} pincodes`} />
        <Stat label="Invites created" value={num.format(t.invites)} hint={`${num.format(t.invitesUsed)} used`} />
        <Stat label="Avg members / home" value={t.homes ? (r.roles.reduce((s, x) => s + x.value, 0) / t.homes).toFixed(1) : '0'} />
        <Stat label="Avg items / list" value={t.lists ? (t.items / t.lists).toFixed(1) : '0'} />
        <Stat label="Avg bills / home" value={t.homes ? (t.bills / t.homes).toFixed(1) : '0'} />
        <Stat label="Completed lists" value={num.format(r.lists.closed)} hint={t.lists ? `${Math.round((r.lists.closed / t.lists) * 100)}% of lists` : undefined} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Lists by status" note="Completed: closed when the last item was ticked. All ticked: every item ticked but not closed. Active: items still to buy. Empty: no items.">
          <Bars
            rows={[
              { label: 'Active', value: r.lists.active },
              { label: 'Completed', value: r.lists.closed },
              { label: 'All ticked', value: r.lists.allTicked },
              { label: 'Empty', value: r.lists.empty },
            ]}
          />
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-2 text-sm font-medium">Items across all lists</p>
            <Bars
              rows={[
                { label: 'To buy', value: r.items.pending },
                { label: 'Bought (ticked)', value: r.items.bought },
              ]}
            />
          </div>
        </Panel>

        <Panel title="Most popular items" note="How many list entries use each item name, across every home.">
          <Bars rows={r.popularItems} empty="No items added yet." />
        </Panel>

        <Panel title="Items by category">
          <Bars rows={r.categories} empty="No items added yet." />
        </Panel>

        <Panel title="Bills uploaded by month" note="Last 12 months with uploads, by bill date.">
          <Bars rows={r.billsByMonth.map((m) => ({ ...m, label: monthLabel(m.label) }))} empty="No bills uploaded yet." />
        </Panel>

        <Panel title="Top stores" note="By number of bills uploaded.">
          <Bars rows={r.stores} empty="No bills uploaded yet." />
        </Panel>

        <Panel title="Homes by city">
          <Bars rows={r.cities} empty="No homes yet." />
        </Panel>

        <Panel title="Members by role">
          <Bars rows={r.roles.map((x) => ({ ...x, label: x.label.charAt(0).toUpperCase() + x.label.slice(1) }))} empty="No members yet." />
        </Panel>

        <Panel title="Newest homes">
          {r.recentHomes.length === 0 ? (
            <Empty>No homes yet.</Empty>
          ) : (
            <Table
              head={['Home', 'City', 'Members', 'Created']}
              rows={r.recentHomes.map((h) => [h.name, h.city || '—', num.format(h.members), h.createdAt ? dateFmt.format(h.createdAt) : '—'])}
              numeric={[2]}
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Community price data"
        note="Prices homes share with others in the same pincode, from uploaded bills, grouped by item and unit. Sorted by how many homes report the item."
      >
        {r.prices.length === 0 ? (
          <Empty>No prices yet. They appear once bills are uploaded.</Empty>
        ) : (
          <Table
            head={['Item', 'Unit', 'Pincodes', 'Homes', 'Lowest', 'Average', 'Highest', 'Cheapest at']}
            rows={r.prices.map((p) => [
              p.name,
              p.unit || '—',
              num.format(p.pincodes),
              num.format(p.homes),
              formatINR(p.min),
              formatINR(p.avg),
              formatINR(p.max),
              p.cheapestStore || '—',
            ])}
            numeric={[2, 3, 4, 5, 6]}
          />
        )}
      </Panel>
    </>
  )
}

function monthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  if (!y || !m) return ym
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}

/** Single-series horizontal bars: one hue, value labelled in text ink. */
function Bars({ rows, empty = 'Nothing yet.' }: { rows: Ranked[]; empty?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  if (rows.length === 0 || max === 0) return <Empty>{empty}</Empty>
  return (
    <ul className="grid gap-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${r.label}: ${num.format(r.value)}`}>
          <span className="truncate text-slate-700 dark:text-slate-300">{r.label}</span>
          <span className="h-3 rounded-sm bg-slate-100 dark:bg-slate-800">
            <span
              className="block h-3 rounded-r-[4px] bg-brand-600"
              style={{ width: r.value ? `${Math.max(2, (r.value / max) * 100)}%` : 0 }}
            />
          </span>
          <span className="w-12 text-right tabular-nums text-slate-700 dark:text-slate-300">{num.format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

function Table({ head, rows, numeric = [] }: { head: string[]; rows: string[][]; numeric?: number[] }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
            {head.map((h, i) => (
              <th key={h} className={`py-2 pr-3 font-medium ${numeric.includes(i) ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
              {row.map((c, i) => (
                <td key={i} className={`py-2 pr-3 ${numeric.includes(i) ? 'text-right tabular-nums' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
