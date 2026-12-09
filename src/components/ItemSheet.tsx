import { useState, type FormEvent } from 'react'
import { guessCategory } from '../lib/parse'
import { CATEGORIES, UNITS, type Category, type Item, type Unit } from '../lib/types'
import type { ItemInput } from '../services/lists'
import { Sheet } from './Sheet'

interface Props {
  item: Item | null
  open: boolean
  onClose: () => void
  onSave: (input: ItemInput) => void
  onDelete?: () => void
}

/** Add or edit an item: name, quantity stepper, unit, category, brand note. */
export function ItemSheet({ item, open, onClose, onSave, onDelete }: Props) {
  return (
    <Sheet open={open} title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      {/* Remount the form for each item so its fields start from that item. */}
      <ItemForm key={item?.id ?? 'new'} item={item} onSave={onSave} onDelete={onDelete} />
    </Sheet>
  )
}

function ItemForm({ item, onSave, onDelete }: Pick<Props, 'item' | 'onSave' | 'onDelete'>) {
  const [name, setName] = useState(item?.name ?? '')
  const [quantity, setQuantity] = useState(item?.quantity ?? 1)
  const [unit, setUnit] = useState<Unit>(item?.unit ?? 'pc')
  const [category, setCategory] = useState<Category | null>(item?.category ?? null)
  const [note, setNote] = useState(item?.note ?? '')

  const effectiveCategory = category ?? guessCategory(name)
  const step = unit === 'g' || unit === 'ml' ? 50 : unit === 'kg' || unit === 'l' ? 0.5 : 1

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave({ name, quantity, unit, category: effectiveCategory, note })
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
