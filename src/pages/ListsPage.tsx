import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { InstallBanner } from '../components/InstallBanner'
import { Sheet } from '../components/Sheet'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import type { GroceryList, Item } from '../lib/types'
import { createList, watchItems, watchLists } from '../services/lists'

export function ListsPage() {
  const { home, canEdit, me } = useActiveHome()
  const { t } = useI18n()
  const [lists, setLists] = useState<GroceryList[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const navigate = useNavigate()

  useEffect(() => watchLists(home.id, setLists, (e) => setError(e.message)), [home.id])

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(false)
    setName('')
    // Open the new list straight away so its "add" options are right there.
    const id = createList(home.id, me.uid, name, (e) => setError(e.message))
    navigate(`/lists/${id}`)
  }

  return (
    <div>
      <InstallBanner />
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('lists')}</h1>
        {canEdit && (
          <button className="btn-secondary min-h-10 text-sm" onClick={() => setCreating(true)}>
            {t('newList')}
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {lists === null && !error && <p className="text-slate-500">{t('loading')}</p>}
      {lists?.length === 0 && <p className="text-slate-500">{t('noListsYet')}</p>}

      <div className="grid gap-3">
        {lists?.map((l) => <ListCard key={l.id} homeId={home.id} list={l} />)}
      </div>

      <Sheet open={creating} title={t('newListTitle')} onClose={() => setCreating(false)}>
        <form className="grid gap-3" onSubmit={onCreate}>
          <input
            className="input"
            autoFocus
            maxLength={40}
            placeholder="Weekly, Monthly, Party…"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {['Weekly', 'Monthly', 'Party'].map((s) => (
              <button type="button" key={s} className="rounded-full bg-slate-100 px-3 py-1.5 text-sm dark:bg-slate-800" onClick={() => setName(s)}>
                {s}
              </button>
            ))}
          </div>
          <button className="btn-primary" disabled={!name.trim()}>
            {t('createList')}
          </button>
        </form>
      </Sheet>
    </div>
  )
}

function ListCard({ homeId, list }: { homeId: string; list: GroceryList }) {
  const { t } = useI18n()
  const [items, setItems] = useState<Item[] | null>(null)
  useEffect(() => watchItems(homeId, list.id, setItems, () => setItems([])), [homeId, list.id])

  const total = items?.length ?? 0
  const done = items?.filter((i) => i.checked).length ?? 0
  const pct = total ? Math.round((done / total) * 100) : 0

  return (
    <Link to={`/lists/${list.id}`} className="card block active:bg-slate-50 dark:active:bg-slate-800">
      <div className="flex items-baseline justify-between">
        <span className="text-lg font-semibold">{list.name}</span>
        <span className="text-sm text-slate-500">
          {items === null ? '…' : total === 0 ? t('empty') : t('xOfYBought', { done, total })}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </Link>
  )
}
