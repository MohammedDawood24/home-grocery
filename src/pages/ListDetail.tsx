import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BillMatchSheet } from '../components/BillMatchSheet'
import { CompareSheet } from '../components/CompareSheet'
import { ItemSheet } from '../components/ItemSheet'
import { PastItemsSheet } from '../components/PastItemsSheet'
import { Sheet } from '../components/Sheet'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { guessCategory, parseQuickAdd } from '../lib/parse'
import { communityMatch, estimateCost, findCommunityPrices, findPrice, formatINR, priceFields, type PriceBook } from '../lib/prices'
import type { CommunityPrice } from '../lib/types-bill'
import { watchCommunityPrices } from '../services/community'
import { CATEGORIES, type FavoriteItem, type GroceryList, type Item, type ShoppingSession } from '../lib/types'
import { addFavorite, removeFavorite, watchFavorites } from '../services/favorites'
import {
  addItem,
  clearChecked,
  closeList,
  deleteItem,
  deleteList,
  renameList,
  reopenList,
  setItemChecked,
  uncheckAll,
  updateItem,
  watchItems,
  watchList,
  watchLists,
  type ItemInput,
} from '../services/lists'
import { addItemsBulk, rememberItem } from '../services/listHistory'
import { createNotification } from '../services/notifications'
import { watchPriceBook } from '../services/purchases'
import { startShopping, stopShopping, watchShoppers } from '../services/shopping'

function formatQty(item: Pick<Item, 'quantity' | 'unit'>) {
  if (item.unit === 'pc') return item.quantity === 1 ? '' : `×${item.quantity}`
  return `${item.quantity} ${item.unit}`
}

export function ListDetail() {
  const { listId = '' } = useParams()
  const { home, canEdit, me } = useActiveHome()
  const navigate = useNavigate()
  const { t } = useI18n()

  const [list, setList] = useState<GroceryList | null | undefined>(undefined)
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState<string | null>(null)
  const [quick, setQuick] = useState('')
  const [editing, setEditing] = useState<Item | null>(null)
  const [adding, setAdding] = useState(false)
  const [comparing, setComparing] = useState<Item | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [shopping, setShopping] = useState(false)
  const [favorites, setFavorites] = useState<FavoriteItem[]>([])
  const [showFavs, setShowFavs] = useState(false)
  const [shoppers, setShoppers] = useState<ShoppingSession[]>([])
  const [priceBook, setPriceBook] = useState<PriceBook>({})
  const [community, setCommunity] = useState<CommunityPrice[]>([])
  const [allLists, setAllLists] = useState<GroceryList[]>([])
  const [picking, setPicking] = useState(false)
  const [matchingBill, setMatchingBill] = useState(false)

  useEffect(() => watchList(home.id, listId, setList), [home.id, listId])
  useEffect(() => watchItems(home.id, listId, setItems, (e) => setError(e.message)), [home.id, listId])
  useEffect(() => watchLists(home.id, setAllLists, () => {}), [home.id])
  useEffect(() => watchFavorites(home.id, setFavorites, () => {}), [home.id])
  useEffect(() => watchShoppers(home.id, listId, setShoppers, () => {}), [home.id, listId])
  useEffect(() => watchPriceBook(home.id, setPriceBook, () => {}), [home.id])
  useEffect(
    () =>
      watchCommunityPrices(me.uid, { id: home.id, pincode: home.pincode }, setCommunity, (e) =>
        console.warn('Community prices unavailable', e),
      ),
    [me.uid, home.id, home.pincode],
  )

  // A list closes itself once every item is bought, and reopens when an item
  // is unticked or a new one added. Every open copy of the list may write the
  // same state; closedBy is whoever ticked the last item, and only they notify.
  useEffect(() => {
    if (!list || !canEdit || items.length === 0) return
    const done = items.every((i) => i.checked)
    if (done && !list.closed) {
      const last = items.reduce((a, b) => ((b.checkedAt?.toMillis() ?? Infinity) > (a.checkedAt?.toMillis() ?? Infinity) ? b : a))
      const by = last.checkedBy ?? me
      closeList(home.id, listId, by).catch((e: Error) => setError(e.message))
      if (by.uid === me.uid) {
        createNotification(home.id, 'shopping_done', me.uid, me.name, `${me.name} bought everything on "${list.name}"`)
      }
    } else if (!done && list.closed) {
      reopenList(home.id, listId).catch((e: Error) => setError(e.message))
    }
  }, [list, items, canEdit, home.id, listId, me])

  // This home's bills first, then the best match a nearby home paid.
  const bestPrice = useCallback(
    (name: string, note = '') =>
      findPrice(priceBook, name, note) ?? communityMatch(findCommunityPrices(community, name, note, 1)[0]),
    [priceBook, community],
  )

  // Items added before prices were saved on them still pick up a bill price.
  const priced = useMemo(
    () =>
      items.map((i) =>
        i.price != null ? i : { ...i, ...priceFields(bestPrice(i.name, i.note)) },
      ),
    [items, bestPrice],
  )

  const { groups, checked, estimate } = useMemo(() => {
    const open = priced.filter((i) => !i.checked)
    const groups = CATEGORIES.map((c) => ({
      category: c,
      items: open.filter((i) => i.category === c).sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((g) => g.items.length > 0)
    const costs = open.map(estimateCost)
    const estimate = {
      total: costs.reduce<number>((sum, c) => sum + (c ?? 0), 0),
      count: costs.filter((c) => c != null).length,
      all: open.length,
    }
    const checked = priced
      .filter((i) => i.checked)
      .sort((a, b) => (b.checkedAt?.toMillis() ?? Infinity) - (a.checkedAt?.toMillis() ?? Infinity))
    return { groups, checked, estimate }
  }, [priced])

  if (list === null) {
    return (
      <div>
        <p className="text-slate-500">{t('listNotExist')}</p>
        <Link to="/" className="text-brand-700">
          {t('backToListsLink')}
        </Link>
      </div>
    )
  }

  const report = (p: Promise<unknown>) => p.catch((e: Error) => setError(e.message))

  // Every add also goes into the list-name history behind "Select from previous".
  const add = (input: ItemInput) => {
    if (list) rememberItem(home.id, list.name, input)
    return report(addItem(home.id, listId, me, input))
  }

  const onQuickAdd = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseQuickAdd(quick)
    if (!parsed) return
    setQuick('')
    add({
      ...parsed,
      category: guessCategory(parsed.name),
      note: '',
      ...priceFields(bestPrice(parsed.name)),
    })
  }

  const onSave = (input: ItemInput) => {
    if (editing) {
      report(updateItem(home.id, listId, editing.id, input))
      if (list) rememberItem(home.id, list.name, input)
    } else add(input)
    setEditing(null)
    setAdding(false)
  }

  const toggle = (item: Item) => {
    if (!canEdit) return
    navigator.vibrate?.(15)
    report(setItemChecked(home.id, listId, item.id, !item.checked, me))
  }

  const allDone = items.length > 0 && checked.length === items.length

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button className="-ml-2 h-10 w-10 rounded-full text-xl" aria-label={t('backToLists')} onClick={() => navigate('/')}>
          ←
        </button>
        <h1 className="min-w-0 flex-1 break-words text-2xl font-bold">{list?.name ?? '…'}</h1>
        <button
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${shopping ? 'bg-brand-700 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
          onClick={() => {
            if (shopping) {
              report(stopShopping(home.id, listId, me.uid))
              setShopping(false)
            } else {
              report(startShopping(home.id, listId, me))
              createNotification(home.id, 'shopping_started', me.uid, me.name, `${me.name} started shopping`)
              setShopping(true)
            }
          }}
          aria-pressed={shopping}
        >
          🛒 {shopping ? t('shopping') : t('shop')}
        </button>
        {canEdit && items.length > 0 && (
          <button
            className="h-10 w-10 rounded-full text-xl"
            aria-label={t('matchBill')}
            title={t('matchBill')}
            onClick={() => setMatchingBill(true)}
          >
            🧾
          </button>
        )}
        {canEdit && (
          <button className="h-10 w-10 rounded-full text-xl" aria-label={t('listOptions')} onClick={() => setMenuOpen(true)}>
            ⋯
          </button>
        )}
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      {shoppers.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {shoppers.map((s) => (
            <span key={s.uid} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-800 dark:bg-brand-900/30 dark:text-brand-200">
              🛒 {s.uid === me.uid ? t('youAreShopping', { name: s.name }) : t('isShopping', { name: s.name })}
            </span>
          ))}
        </div>
      )}

      {items.length === 0 && list && canEdit && (
        <div className="mb-4 grid gap-3">
          <button className="card flex items-center gap-3 text-left active:bg-slate-50 dark:active:bg-slate-800" onClick={() => setAdding(true)}>
            <span className="text-2xl">➕</span>
            <span>
              <span className="block font-semibold">{t('addNewItem')}</span>
              <span className="block text-sm text-slate-500">{t('addNewItemHint')}</span>
            </span>
          </button>
          <button className="card flex items-center gap-3 text-left active:bg-slate-50 dark:active:bg-slate-800" onClick={() => setPicking(true)}>
            <span className="text-2xl">📋</span>
            <span>
              <span className="block font-semibold">{t('selectFromPrevious')}</span>
              <span className="block text-sm text-slate-500">
                {t('selectFromPreviousHint', { name: list.name })}
              </span>
            </span>
          </button>
        </div>
      )}
      {items.length === 0 && !canEdit && <p className="text-slate-500">{t('nothingHereYet')}</p>}
      {list?.closed && allDone ? (
        <div className="card mb-4 border-2 border-brand-600 bg-brand-50 text-center dark:bg-brand-900/20">
          <p className="text-lg font-semibold text-brand-800 dark:text-brand-200">✅ {t('listCompleted')}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t('listCompletedDesc', { count: items.length })}
            {list.closedBy ? ` · ${t('boughtBy', { name: list.closedBy.name })}` : ''}
            {list.closedAt ? ` · ${list.closedAt.toDate().toLocaleDateString()}` : ''}
          </p>
          {canEdit && (
            <button className="btn-secondary mt-3 w-full" onClick={() => report(uncheckAll(home.id, listId, items))}>
              {t('shopAgain')}
            </button>
          )}
        </div>
      ) : (
        allDone && <p className="card mb-4 text-center text-lg">{t('allDone')}</p>
      )}
      {canEdit && !allDone && items.length > 0 && (
        <button
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-3 text-left active:bg-slate-50 dark:border-slate-700 dark:active:bg-slate-800"
          onClick={() => setMatchingBill(true)}
        >
          <span className="text-2xl">🧾</span>
          <span>
            <span className="block font-semibold">{t('matchBill')}</span>
            <span className="block text-sm text-slate-500">{t('matchBillHint')}</span>
          </span>
        </button>
      )}
      {estimate.count > 0 && (
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
          <span className="font-semibold">{t('estTotal', { total: formatINR(estimate.total) })}</span>
          {estimate.count < estimate.all && (
            <span className="text-slate-500"> · {t('estTotalPartial', { count: estimate.count, all: estimate.all })}</span>
          )}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5">
        {groups.map((g) => (
          <section key={g.category}>
            <h2 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{g.category}</h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {g.items.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  large={shopping}
                  onToggle={() => toggle(item)}
                  onEdit={canEdit ? () => setEditing(items.find((i) => i.id === item.id) ?? item) : undefined}
                  onCompare={() => setComparing(item)}
                />
              ))}
            </ul>
          </section>
        ))}

        {!shopping && checked.length > 0 && (
          <section>
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('inTheCart', { count: checked.length })}</h2>
              {canEdit && (
                <button className="text-sm text-brand-700" onClick={() => report(clearChecked(home.id, listId, items))}>
                  {t('clear')}
                </button>
              )}
            </div>
            <ul className="divide-y divide-slate-100 opacity-70 dark:divide-slate-800">
              {checked.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  onToggle={() => toggle(item)}
                  onEdit={canEdit ? () => setEditing(items.find((i) => i.id === item.id) ?? item) : undefined}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      {canEdit && (
        <form onSubmit={onQuickAdd} className="fixed inset-x-0 bottom-16 z-20 mb-[env(safe-area-inset-bottom)] px-4 pb-3">
          <div className="mx-auto flex max-w-lg gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
            <input
              className="min-h-12 min-w-0 flex-1 bg-transparent px-2 text-base outline-none"
              placeholder={t('addItemPlaceholder')}
              aria-label={t('addItemPlaceholder')}
              enterKeyHint="done"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
            />
            {items.length > 0 && (
              <button type="button" className="btn-secondary w-12 px-0" aria-label={t('selectFromPrevious')} title={t('selectFromPrevious')} onClick={() => setPicking(true)}>
                📋
              </button>
            )}
            {favorites.length > 0 && (
              <button type="button" className="btn-secondary w-12 px-0" aria-label={t('addFromFavorites')} onClick={() => setShowFavs(true)}>
                ★
              </button>
            )}
            <button type="button" className="btn-secondary w-12 px-0" aria-label={t('addWithDetails')} onClick={() => setAdding(true)}>
              ⋯
            </button>
            <button className="btn-primary w-12 px-0 text-2xl" aria-label={t('add')} disabled={!quick.trim()}>
              +
            </button>
          </div>
        </form>
      )}

      <ItemSheet
        open={adding || editing !== null}
        item={editing}
        onClose={() => {
          setAdding(false)
          setEditing(null)
        }}
        onSave={onSave}
        priceBook={priceBook}
        community={community}
        pincode={home.pincode}
        onDelete={
          editing
            ? () => {
                report(deleteItem(home.id, listId, editing.id))
                setEditing(null)
              }
            : undefined
        }
      />

      {list && (
        <PastItemsSheet
          open={picking}
          homeId={home.id}
          list={list}
          lists={allLists}
          current={items}
          onClose={() => setPicking(false)}
          onAdd={(inputs) => {
            setPicking(false)
            report(addItemsBulk(home.id, listId, list.name, me, inputs))
          }}
        />
      )}

      {list && (
        <BillMatchSheet
          open={matchingBill}
          listId={listId}
          listName={list.name}
          items={items}
          onClose={() => setMatchingBill(false)}
        />
      )}

      <CompareSheet
        open={comparing !== null}
        item={comparing}
        priceBook={priceBook}
        onClose={() => setComparing(null)}
      />

      {list && (
        <ListMenu
          open={menuOpen}
          list={list}
          onClose={() => setMenuOpen(false)}
          onRename={(name) => report(renameList(home.id, listId, name))}
          onDelete={async () => {
            if (!confirm(t('deleteListConfirm', { name: list.name }))) return
            setMenuOpen(false)
            navigate('/')
            await report(deleteList(home.id, listId))
          }}
          onShare={() => shareList(list, items)}
          onSaveAllAsFavorites={() => {
            const unchecked = items.filter((i) => !i.checked)
            for (const item of unchecked) {
              report(addFavorite(home.id, { name: item.name, quantity: item.quantity, unit: item.unit, category: item.category, note: item.note }))
            }
          }}
        />
      )}

      <Sheet open={showFavs} title={t('favorites')} onClose={() => setShowFavs(false)}>
        <div className="grid gap-2">
          {favorites.length === 0 && <p className="text-sm text-slate-500">{t('noFavoritesYet')}</p>}
          {favorites.map((fav) => (
            <div key={fav.id} className="flex items-center gap-2">
              <button
                className="flex-1 rounded-lg bg-slate-50 p-2 text-left dark:bg-slate-800"
                onClick={() => {
                  add({ name: fav.name, quantity: fav.quantity, unit: fav.unit, category: fav.category, note: fav.note })
                  setShowFavs(false)
                }}
              >
                <span className="font-medium">{fav.name}</span>
                {fav.quantity > 1 || fav.unit !== 'pc' ? (
                  <span className="ml-1 text-sm text-slate-500">{fav.quantity} {fav.unit}</span>
                ) : null}
              </button>
              <button
                className="text-sm text-red-500"
                onClick={() => report(removeFavorite(home.id, fav.id))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  )
}

function ItemRow({
  item,
  large,
  onToggle,
  onEdit,
  onCompare,
}: {
  item: Item
  large?: boolean
  onToggle: () => void
  onEdit?: () => void
  onCompare?: () => void
}) {
  const { t } = useI18n()
  const qty = formatQty(item)
  const cost = estimateCost(item)
  return (
    <li className="flex items-center gap-2 py-1">
      <button
        className="flex h-12 w-12 shrink-0 items-center justify-center"
        aria-label={item.checked ? t('untick', { name: item.name }) : t('tick', { name: item.name })}
        aria-pressed={item.checked}
        onClick={onToggle}
      >
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold ${
            item.checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 dark:border-slate-600'
          }`}
        >
          {item.checked ? (item.checkedBy?.name?.[0]?.toUpperCase() ?? '✓') : ''}
        </span>
      </button>
      <button className="min-w-0 flex-1 py-2 text-left" onClick={onEdit} disabled={!onEdit}>
        <span className={`block break-words ${large ? 'text-xl' : 'text-base'} ${item.checked ? 'line-through' : ''}`}>
          {item.name} {qty && <span className="text-slate-500">{qty}</span>}
        </span>
        <span className="block break-words text-xs text-slate-500">
          {[
            item.note,
            item.price != null
              ? `${formatINR(cost ?? item.price)}${cost == null && item.priceUnit ? `/${item.priceUnit}` : ''}${item.priceStore ? ` @ ${item.priceStore}` : ''}`
              : '',
            item.checked && item.checkedBy ? t('boughtBy', { name: item.checkedBy.name }) : t('addedBy', { name: item.addedBy?.name ?? '' })]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </button>
      {onCompare && (
        <button className="h-10 shrink-0 rounded-full bg-slate-100 px-3 text-sm font-medium dark:bg-slate-800" aria-label={t('comparePrices', { name: item.name })} onClick={onCompare}>
          ₹
        </button>
      )}
    </li>
  )
}

function ListMenu({
  open,
  list,
  onClose,
  onRename,
  onDelete,
  onShare,
  onSaveAllAsFavorites,
}: {
  open: boolean
  list: GroceryList
  onClose: () => void
  onRename: (name: string) => void
  onDelete: () => void
  onShare: () => void
  onSaveAllAsFavorites: () => void
}) {
  const { t } = useI18n()
  const [name, setName] = useState(list.name)
  return (
    <Sheet open={open} title={t('listOptions')} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) onRename(name)
          onClose()
        }}
      >
        <label className="label" htmlFor="list-name">
          {t('name')}
        </label>
        <input id="list-name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary">{t('saveName')}</button>
        <button type="button" className="btn-secondary" onClick={onShare}>
          {t('shareAsText')}
        </button>
        <button type="button" className="btn-secondary" onClick={() => { onSaveAllAsFavorites(); onClose() }}>
          {t('saveAllAsFavorites')}
        </button>
        <button type="button" className="btn-danger" onClick={onDelete}>
          {t('deleteList')}
        </button>
      </form>
    </Sheet>
  )
}

async function shareList(list: GroceryList, items: Item[]) {
  const lines = items
    .filter((i) => !i.checked)
    .map((i) => `• ${i.name}${formatQty(i) ? ` (${formatQty(i)})` : ''}${i.note ? ` – ${i.note}` : ''}`)
  const text = `${list.name} list:\n${lines.join('\n')}`
  if (navigator.share) {
    await navigator.share({ text }).catch(() => undefined)
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }
}
