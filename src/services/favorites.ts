import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { FavoriteItem } from '../lib/types'

const favCol = (homeId: string) => collection(db, 'homes', homeId, 'favorites')

export function watchFavorites(homeId: string, onChange: (favs: FavoriteItem[]) => void, onError: (e: Error) => void) {
  return onSnapshot(favCol(homeId), (snap) => {
    const favs = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FavoriteItem)
    favs.sort((a, b) => a.name.localeCompare(b.name))
    onChange(favs)
  }, onError)
}

export async function addFavorite(homeId: string, item: Omit<FavoriteItem, 'id'>) {
  await addDoc(favCol(homeId), item)
}

export async function removeFavorite(homeId: string, favId: string) {
  await deleteDoc(doc(favCol(homeId), favId))
}
