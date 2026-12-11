import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Category, GroceryList, Item, Person, Unit } from '../lib/types'

const listsCol = (homeId: string) => collection(db, 'homes', homeId, 'lists')
const itemsCol = (homeId: string, listId: string) => collection(db, 'homes', homeId, 'lists', listId, 'items')

export function watchLists(homeId: string, onChange: (lists: GroceryList[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(listsCol(homeId), orderBy('createdAt', 'asc')),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as GroceryList)),
    onError,
  )
}

export function watchList(homeId: string, listId: string, onChange: (list: GroceryList | null) => void) {
  return onSnapshot(doc(listsCol(homeId), listId), (snap) =>
    onChange(snap.exists() ? ({ id: snap.id, ...snap.data() } as GroceryList) : null),
  )
}

/** Returns the new list's id at once; the write syncs in the background. */
export function createList(homeId: string, uid: string, name: string, onError?: (e: Error) => void) {
  const ref = doc(listsCol(homeId))
  setDoc(ref, { name: name.trim(), createdBy: uid, createdAt: serverTimestamp() }).catch((e: Error) => onError?.(e))
  return ref.id
}

export async function renameList(homeId: string, listId: string, name: string) {
  await updateDoc(doc(listsCol(homeId), listId), { name: name.trim() })
}

export async function deleteList(homeId: string, listId: string) {
  // Firestore does not delete subcollections, so clear the items first.
  const items = await getDocs(itemsCol(homeId, listId))
  const batch = writeBatch(db)
  items.forEach((d) => batch.delete(d.ref))
  batch.delete(doc(listsCol(homeId), listId))
  await batch.commit()
}

export function watchItems(homeId: string, listId: string, onChange: (items: Item[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    itemsCol(homeId, listId),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Item)),
    onError,
  )
}

export interface ItemInput {
  name: string
  quantity: number
  unit: Unit
  category: Category
  note: string
  price?: number | null
  priceUnit?: string | null
  priceStore?: string | null
}

export async function addItem(homeId: string, listId: string, by: Person, input: ItemInput) {
  // Not awaited by callers that want instant UI: Firestore applies the write
  // locally first and syncs when online.
  return addDoc(itemsCol(homeId, listId), {
    price: null,
    priceUnit: null,
    priceStore: null,
    ...input,
    name: input.name.trim(),
    note: input.note.trim(),
    checked: false,
    addedBy: by,
    addedAt: serverTimestamp(),
    checkedBy: null,
    checkedAt: null,
  })
}

export async function updateItem(homeId: string, listId: string, itemId: string, input: ItemInput) {
  await updateDoc(doc(itemsCol(homeId, listId), itemId), { ...input, name: input.name.trim(), note: input.note.trim() })
}

export async function setItemChecked(homeId: string, listId: string, itemId: string, checked: boolean, by: Person) {
  await updateDoc(doc(itemsCol(homeId, listId), itemId), {
    checked,
    checkedBy: checked ? by : null,
    checkedAt: checked ? serverTimestamp() : null,
  })
}

export async function deleteItem(homeId: string, listId: string, itemId: string) {
  await deleteDoc(doc(itemsCol(homeId, listId), itemId))
}

export async function clearChecked(homeId: string, listId: string, items: Item[]) {
  const batch = writeBatch(db)
  items.filter((i) => i.checked).forEach((i) => batch.delete(doc(itemsCol(homeId, listId), i.id)))
  await batch.commit()
}

/** Marks a list as done. closedBy is whoever ticked the last item. */
export async function closeList(homeId: string, listId: string, by: Person) {
  await updateDoc(doc(listsCol(homeId), listId), { closed: true, closedBy: by, closedAt: serverTimestamp() })
}

export async function reopenList(homeId: string, listId: string) {
  await updateDoc(doc(listsCol(homeId), listId), { closed: false, closedBy: null, closedAt: null })
}

/** "Shop again": unticks every item and reopens the list, keeping the prices. */
export async function uncheckAll(homeId: string, listId: string, items: Item[]) {
  const batch = writeBatch(db)
  items
    .filter((i) => i.checked)
    .forEach((i) => batch.update(doc(itemsCol(homeId, listId), i.id), { checked: false, checkedBy: null, checkedAt: null }))
  batch.update(doc(listsCol(homeId), listId), { closed: false, closedBy: null, closedAt: null })
  await batch.commit()
}

export interface BillPriceUpdate {
  itemId: string
  /** Already ticked items keep who bought them; only the price changes. */
  alreadyChecked: boolean
  price: number | null
  priceUnit: string | null
  priceStore: string | null
}

/**
 * Applies a matched bill in one write: ticks the matched items, stores the
 * bill's prices on them, and adds any extra bill lines as bought items.
 */
export async function applyBillToList(
  homeId: string,
  listId: string,
  by: Person,
  updates: BillPriceUpdate[],
  extras: ItemInput[],
) {
  const batch = writeBatch(db)
  for (const u of updates) {
    const prices = { price: u.price, priceUnit: u.priceUnit, priceStore: u.priceStore }
    batch.update(
      doc(itemsCol(homeId, listId), u.itemId),
      u.alreadyChecked ? prices : { ...prices, checked: true, checkedBy: by, checkedAt: serverTimestamp() },
    )
  }
  for (const input of extras) {
    batch.set(doc(itemsCol(homeId, listId)), {
      price: null,
      priceUnit: null,
      priceStore: null,
      ...input,
      name: input.name.trim(),
      note: input.note.trim(),
      checked: true,
      addedBy: by,
      addedAt: serverTimestamp(),
      checkedBy: by,
      checkedAt: serverTimestamp(),
    })
  }
  await batch.commit()
}

