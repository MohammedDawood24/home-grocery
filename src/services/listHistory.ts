import { collection, doc, getDocs, query, serverTimestamp, setDoc, where, writeBatch, type Timestamp } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { GroceryList, Item, Person } from '../lib/types'
import type { ItemInput } from './lists'

/**
 * Every item ever added to a list, remembered by list name, so a new "Monthly"
 * list can pull in what past "Monthly" lists had even after those items were
 * cleared or the old list was deleted.
 *
 * homes/{homeId}/listHistory/{listKey__itemKey}
 */
const historyCol = (homeId: string) => collection(db, 'homes', homeId, 'listHistory')

export interface PastItem extends ItemInput {
  /** Same name + note means the same item. */
  key: string
  lastAddedAt: number
}

/** "Monthly ", "monthly" and "MONTHLY" are the same list name. */
export const listKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

const itemKey = (name: string, note: string) => `${listKey(name)}|${listKey(note)}`

// Firestore ids cannot contain "/" and must stay under 1500 bytes.
const docId = (listName: string, item: Pick<ItemInput, 'name' | 'note'>) =>
  encodeURIComponent(`${listKey(listName)}__${itemKey(item.name, item.note)}`).slice(0, 1400)

function clean(input: ItemInput) {
  return {
    name: input.name.trim(),
    quantity: input.quantity,
    unit: input.unit,
    category: input.category,
    note: input.note.trim(),
    price: input.price ?? null,
    priceUnit: input.priceUnit ?? null,
    priceStore: input.priceStore ?? null,
  }
}

/** Remember an item under its list's name. Fire and forget: failures only log. */
export function rememberItem(homeId: string, listName: string, input: ItemInput) {
  if (!listName.trim() || !input.name.trim()) return
  setDoc(doc(historyCol(homeId), docId(listName, input)), {
    ...clean(input),
    listName: listKey(listName),
    lastAddedAt: serverTimestamp(),
  }).catch((e) => console.warn('Could not save list history', e))
}

const millis = (t?: Timestamp | null) => t?.toMillis?.() ?? Date.now()

/**
 * Items from all earlier lists with this name: the saved history plus whatever
 * still sits in other same-name lists (covers items added before history was
 * kept). One entry per item, the most recent version wins.
 */
export async function loadPastItems(homeId: string, list: GroceryList, allLists: GroceryList[]): Promise<PastItem[]> {
  const key = listKey(list.name)
  const byKey = new Map<string, PastItem>()
  const keep = (input: ItemInput, at: number) => {
    const k = itemKey(input.name, input.note)
    const prev = byKey.get(k)
    if (!prev || prev.lastAddedAt < at) byKey.set(k, { ...clean(input), key: k, lastAddedAt: at })
  }

  const sameName = allLists.filter((l) => l.id !== list.id && listKey(l.name) === key)
  const [history, ...listItems] = await Promise.all([
    getDocs(query(historyCol(homeId), where('listName', '==', key))).catch((e) => {
      console.warn('List history unavailable', e)
      return null
    }),
    ...sameName.map((l) => getDocs(collection(db, 'homes', homeId, 'lists', l.id, 'items'))),
  ])

  history?.forEach((d) => {
    const data = d.data() as ItemInput & { lastAddedAt?: Timestamp | null }
    keep(data, millis(data.lastAddedAt))
  })
  listItems.forEach((snap) =>
    snap.forEach((d) => {
      const item = d.data() as Item
      keep(item, millis(item.addedAt))
    }),
  )
  return [...byKey.values()]
}

/** Add many items to a list in one write, then remember them. */
export async function addItemsBulk(homeId: string, listId: string, listName: string, by: Person, inputs: ItemInput[]) {
  // A batch holds at most 500 writes.
  for (let i = 0; i < inputs.length; i += 400) {
    const chunk = inputs.slice(i, i + 400)
    const items = writeBatch(db)
    const history = writeBatch(db)
    for (const input of chunk) {
      items.set(doc(collection(db, 'homes', homeId, 'lists', listId, 'items')), {
        ...clean(input),
        checked: false,
        addedBy: by,
        addedAt: serverTimestamp(),
        checkedBy: null,
        checkedAt: null,
      })
      history.set(doc(historyCol(homeId), docId(listName, input)), {
        ...clean(input),
        listName: listKey(listName),
        lastAddedAt: serverTimestamp(),
      })
    }
    // Kept apart so the items still land if history cannot be written.
    history.commit().catch((e) => console.warn('Could not save list history', e))
    await items.commit()
  }
}

export { itemKey }
