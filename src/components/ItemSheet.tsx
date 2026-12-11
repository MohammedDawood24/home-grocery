import { useState, type FormEvent } from 'react'
import { useI18n } from '../context/I18nContext'
import { guessCategory } from '../lib/parse'
import { communityMatch, compareQuery, findCommunityPrices, findPrice, formatINR, type PriceBook } from '../lib/prices'
import type { CommunityPrice } from '../lib/types-bill'
import { isValidPincode } from '../services/community'
import { CATEGORIES, UNITS, type Category, type Item, type Unit } from '../lib/types'
import type { ItemInput } from '../services/lists'
import { OnlinePrices } from './OnlinePrices'
import { Sheet } from './Sheet'

interface Props {
  item: Item | null
  open: boolean
  onClose: () => void
  onSave: (input: ItemInput) => void
  onDelete?: () => void
  /** Past bill prices, used to fill in the price while the name is typed. */
  priceBook: PriceBook
  /** Bill prices from other homes in the same pincode. */
  community: CommunityPrice[]
  /** This home's pincode; community prices need one. */
  pincode: string
}

/** Add or edit an item: name, quantity stepper, unit, category, brand note. */
export function ItemSheet({ item, open, onClose, onSave, onDelete, priceBook, community, pincode }: Props) {
  return (
    <Sheet open={open} title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      {/* Remount the form for each item so its fields start from that item. */}
      <ItemForm
        key={item?.id ?? 'new'}
        item={item}
        onSave={onSave}
        onDelete={onDelete}
        priceBook={priceBook}
        community={community}
        pincode={pincode}
      />
    </Sheet>
  )
}

function ItemForm({
  item,
  onSave,
  onDelete,
  priceBook,
  community,
  pincode,
}: Pick<Props, 'item' | 'onSave' | 'onDelete' | 'priceBook' | 'community' | 'pincode'>) {
  const { t } = useI18n()
  const [name, setName] = useState(item?.name ?? '')
  const [quantity, setQuantity] = useState(item?.quantity ?? 1)
  const [unit, setUnit] = useState<Unit>(item?.unit ?? 'pc')
  const [category, setCategory] = useState<Category | null>(item?.category ?? null)
  const [note, setNote] = useState(item?.note ?? '')
  // Until the price or shop is typed by hand, both follow the price book match.
  const [priceEdited, setPriceEdited] = useState(item?.price != null)
  const [priceText, setPriceText] = useState(item?.price != null ? String(item.price) : '')
  const [store, setStore] = useState(item?.priceStore ?? '')
  const [priceUnit, setPriceUnit] = useState<string | null>(item?.priceUnit ?? null)

  const ownMatch = name.trim() ? findPrice(priceBook, name, note) : null
  const nearby = name.trim() ? findCommunityPrices(community, name, note) : []
  // No bill of our own for this item: fall back to what a nearby home paid.
  const match = ownMatch ?? communityMatch(nearby[0])
  const fromNearby = !ownMatch && match !== null
  const shownPrice = priceEdited ? priceText : match ? String(match.lastPrice.unitPrice) : ''
  const shownStore = priceEdited ? store : (match?.lastPrice.storeName ?? '')
  const shownUnit = priceEdited ? priceUnit : (match?.lastPrice.unit || null)
  const editPrice = () => {
    if (priceEdited) return
    setPriceEdited(true)
    setPriceText(shownPrice)
    setStore(shownStore)
    setPriceUnit(shownUnit)
  }

  const pickNearby = (p: CommunityPrice) => {
    setPriceEdited(true)
    setPriceText(String(p.unitPrice))
    setStore(p.storeName)
    setPriceUnit(p.unit || null)
  }

  const effectiveCategory = category ?? guessCategory(name)
  const step = unit === 'g' || unit === 'ml' ? 50 : unit === 'kg' || unit === 'l' ? 0.5 : 1

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const price = Number(shownPrice)
    const hasPrice = shownPrice.trim() !== '' && Number.isFinite(price) && price >= 0
    onSave({
      name,
      quantity,
      unit,
      category: effectiveCategory,
      note,
      price: hasPrice ? price : null,
      priceUnit: hasPrice ? (shownUnit ?? unit) : null,
      priceStore: hasPrice ? shownStore.trim() || null : null,
    })
  }

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <div>
        <label className="label" htmlFor="item-name">
          Item
        </label>
        <input id="item-name" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div>
          <span className="label">Quantity</span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary w-12 px-0" aria-label="Less" onClick={() => setQuantity((q) => Math.max(step, +(q - step).toFixed(2)))}>
              −
            </button>
            <input
              className="input text-center"
              inputMode="decimal"
              aria-label="Quantity"
              value={quantity}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (!Number.isNaN(n)) setQuantity(n)
              }}
            />
            <button type="button" className="btn-secondary w-12 px-0" aria-label="More" onClick={() => setQuantity((q) => +(q + step).toFixed(2))}>
              +
            </button>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="item-unit">
            Unit
          </label>
          <select id="item-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="item-category">
          Category
        </label>
        <select id="item-category" className="input" value={effectiveCategory} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="item-note">
          Note (brand, size)
        </label>
        <input
          id="item-note"
          className="input"
          maxLength={120}
          placeholder="Amul, not Mother Dairy"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <div>
        <span className="label">{t('priceLabel')}</span>
        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">₹</span>
            <input
              className="input pl-7"
              inputMode="decimal"
              aria-label={t('priceLabel')}
              placeholder="0"
              value={shownPrice}
              onChange={(e) => {
                editPrice()
                if (/^\d*\.?\d{0,2}$/.test(e.target.value)) setPriceText(e.target.value)
              }}
            />
          </div>
          <input
            className="input"
            maxLength={60}
            aria-label={t('priceStoreLabel')}
            placeholder={t('priceStoreLabel')}
            value={shownStore}
            onChange={(e) => {
              editPrice()
              setStore(e.target.value)
            }}
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {!priceEdited && match
            ? t(fromNearby ? 'priceFromNearby' : 'priceFromBill', {
                price: `${formatINR(match.lastPrice.unitPrice)}${match.lastPrice.unit ? `/${match.lastPrice.unit}` : ''}`,
                store: match.lastPrice.storeName,
                date: match.lastPrice.date,
              })
            : priceEdited && match
              ? (
                  <button
                    type="button"
                    className="text-brand-700"
                    onClick={() => setPriceEdited(false)}
                  >
                    {t('useLastPaid', { price: formatINR(match.lastPrice.unitPrice), store: match.lastPrice.storeName })}
                  </button>
                )
              : name.trim()
                ? t('noPastPrice')
                : null}
        </p>
      </div>

      {name.trim() && (
        <div>
          <span className="label">{t('nearbyPrices')}</span>
          {!isValidPincode(pincode) ? (
            <p className="text-sm text-slate-500">{t('addPincodeForNearby')}</p>
          ) : nearby.length === 0 ? (
            <p className="text-sm text-slate-500">{t('noNearbyPrices', { pincode })}</p>
          ) : (
            <div className="card p-3">
              <ul className="grid gap-2">
                {nearby.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full items-baseline justify-between gap-3 text-left text-sm"
                      onClick={() => pickNearby(p)}
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-700 dark:text-slate-200">{p.storeName || '—'}</span>
                        <span className="line-clamp-1 text-xs text-slate-500">
                          {p.name}
                          {p.date ? ` · ${p.date}` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-brand-700 dark:text-brand-400">
                        {formatINR(p.unitPrice)}
                        {p.unit ? `/${p.unit}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-500">{t('nearbyPricesHint', { pincode })}</p>
            </div>
          )}
        </div>
      )}

      {name.trim() && (
        <div>
          <span className="label">{t('compareOnline')}</span>
          <OnlinePrices query={compareQuery({ name, note })} delay={800} />
        </div>
      )}

      <button className="btn-primary" disabled={!name.trim() || quantity <= 0}>
        {item ? 'Save' : 'Add to list'}
      </button>
      {item && onDelete && (
        <button type="button" className="btn-danger" onClick={onDelete}>
          Delete item
        </button>
      )}
    </form>
  )
}
