import {
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { collection } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Person, ShoppingSession } from '../lib/types'

const sessionsCol = (homeId: string, listId: string) =>
  collection(db, 'homes', homeId, 'lists', listId, 'shoppers')

export function watchShoppers(
  homeId: string,
  listId: string,
  onChange: (shoppers: ShoppingSession[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(sessionsCol(homeId, listId), (snap) => {
    onChange(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as ShoppingSession))
  }, onError)
}

export async function startShopping(homeId: string, listId: string, person: Person) {
  await setDoc(doc(sessionsCol(homeId, listId), person.uid), {
    name: person.name,
    startedAt: serverTimestamp(),
  })
}

export async function stopShopping(homeId: string, listId: string, uid: string) {
  await deleteDoc(doc(sessionsCol(homeId, listId), uid))
}
