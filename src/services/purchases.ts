import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Person } from '../lib/types'
import type { PriceEntry, Purchase, PurchaseItem } from '../lib/types-bill'

export function watchPurchases(homeId: string, onChange: (p: Purchase[]) => void, onError: (e: Error) => void) {
  const q = query(collection(db, 'homes', homeId, 'purchases'), orderBy('uploadedAt', 'desc'))
  return onSnapshot(q, (snap) => {
    onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Purchase))
  }, onError)
}

export async function savePurchase(
  homeId: string,
  data: { storeName: string; date: string; items: PurchaseItem[]; total: number },
  uploadedBy: Person,
) {
  const ref = await addDoc(collection(db, 'homes', homeId, 'purchases'), {
    homeId,
    storeName: data.storeName,
    date: data.date,
    items: data.items,
    total: data.total,
    uploadedBy: { uid: uploadedBy.uid, name: uploadedBy.name },
    uploadedAt: serverTimestamp(),
  })

  for (const item of data.items) {
    const priceKey = item.name.toLowerCase().replace(/\s+/g, '-')
    await setDoc(doc(db, 'homes', homeId, 'priceBook', priceKey), {
      name: item.name,
      lastPrice: {
        storeName: data.storeName,
        unitPrice: item.unitPrice,
        unit: item.unit,
        date: data.date,
        purchaseId: ref.id,
      } satisfies PriceEntry,
      updatedAt: serverTimestamp(),
    }, { merge: true })

    await addDoc(collection(db, 'homes', homeId, 'priceBook', priceKey, 'history'), {
      storeName: data.storeName,
      unitPrice: item.unitPrice,
      unit: item.unit,
      date: data.date,
      purchaseId: ref.id,
    } satisfies PriceEntry)
  }

  return ref.id
}

export async function getPriceHistory(homeId: string, itemKey: string): Promise<PriceEntry[]> {
  const q = query(collection(db, 'homes', homeId, 'priceBook', itemKey, 'history'), orderBy('date', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) => d.data() as PriceEntry)
}

export function watchPriceBook(homeId: string, onChange: (entries: Record<string, { name: string; lastPrice: PriceEntry }>) => void, onError: (e: Error) => void) {
  return onSnapshot(collection(db, 'homes', homeId, 'priceBook'), (snap) => {
    const book: Record<string, { name: string; lastPrice: PriceEntry }> = {}
    for (const d of snap.docs) {
      book[d.id] = d.data() as { name: string; lastPrice: PriceEntry }
    }
    onChange(book)
  }, onError)
}
