import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../context/I18nContext'
import { formatINR } from '../lib/prices'
import { CATEGORIES, type GroceryList, type Item } from '../lib/types'
import { itemKey, loadPastItems, type PastItem } from '../services/listHistory'
import type { ItemInput } from '../services/lists'
import { Sheet } from './Sheet'

interface Props {
  open: boolean
  homeId: string
  list: GroceryList
  lists: GroceryList[]
  /** Items already on this list; shown as added and not selectable. */
  current: Item[]
  onClose: () => void
  onAdd: (inputs: ItemInput[]) => void
}

/** Pick items, many at once, from every earlier list with the same name. */
export function PastItemsSheet({ open, homeId, list, lists, current, onClose, onAdd }: Props) {
  const { t } = useI18n()
  return (
    <Sheet open={open} title={t('pickFromPrevious', { name: list.name })} onClose={onClose}>
      {open && <Picker homeId={homeId} list={list} lists={lists} current={current} onAdd={onAdd} />}
    </Sheet>
  )
}

function Picker({ homeId, list, lists, current, onAdd }: Omit<Props, 'open' | 'onClose'>) {
  const { t } = useI18n()
  const [past, setPast] = useState<PastItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')

  // Load once per opening (this component mounts each time the sheet opens).
  const [source] = useState(() => ({ list, lists }))
  useEffect(() => {
    let live = true
    loadPastItems(homeId, source.list, source.lists)
      .then((p) => live && setPast(p))
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [homeId, source])

  const onList = useMemo(() => new Set(current.map((i) => itemKey(i.name, i.note))), [current])

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const shown = (past ?? []).filter((p) => !q || p.name.toLowerCase().includes(q) || p.note.toLowerCase().includes(q))
    return CATEGORIES.map((c) => ({
      category: c,
      items: shown.filter((p) => p.category === c).sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((g) => g.items.length > 0)
  }, [past, search])

  const selectable = groups.flatMap((g) => g.items).filter((p) => !onList.has(p.key))
  const allSelected = selectable.length > 0 && selectable.every((p) => selected.has(p.key))

  const toggle = (key: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const toggleAll = () =>
    setSelected((s) => {
      const next = new Set(s)
      for (const p of selectable) {
        if (allSelected) next.delete(p.key)
        else next.add(p.key)
      }
      return next
    })

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (past === null) return <p className="text-slate-500">{t('loading')}</p>
  if (past.length === 0) return <p className="text-sm text-slate-500">{t('noPreviousItems', { name: list.name })}</p>

  const chosen = past.filter((p) => selected.has(p.key) && !onList.has(p.key))

  return (
    <div className="grid gap-3">
      {past.length > 8 && (
        <input
          className="input"
          placeholder={t('searchItems')}
          aria-label={t('searchItems')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}

      <label className="flex min-h-11 items-center gap-3 rounded-lg bg-slate-50 px-3 font-medium dark:bg-slate-800">
        <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={allSelected} disabled={selectable.length === 0} onChange={toggleAll} />
        {t('selectAll')} <span className="text-sm font-normal text-slate-500">({selectable.length})</span>
      </label>

      {groups.map((g) => (
        <section key={g.category}>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.category}</h3>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {g.items.map((p) => {
              const already = onList.has(p.key)
              return (
                <li key={p.key}>
                  <label className={`flex min-h-12 items-center gap-3 py-2 ${already ? 'opacity-50' : ''}`}>
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-brand-600"
                      checked={already || selected.has(p.key)}
                      disabled={already}
                      onChange={() => toggle(p.key)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">
                        {p.name} <span className="text-slate-500">{p.quantity} {p.unit}</span>
                      </span>
                      <span className="block break-words text-xs text-slate-500">
                        {[
                          p.note,
                          p.price != null ? `${formatINR(p.price)}${p.priceUnit ? `/${p.priceUnit}` : ''}${p.priceStore ? ` @ ${p.priceStore}` : ''}` : '',
                          already ? t('alreadyOnList') : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <div className="sticky bottom-0 -mx-5 -mb-5 bg-white px-5 pt-2 pb-5 dark:bg-slate-900">
        <button className="btn-primary w-full" disabled={chosen.length === 0} onClick={() => onAdd(chosen)}>
          {t('addSelected', { count: chosen.length })}
        </button>
      </div>
    </div>
  )
}
