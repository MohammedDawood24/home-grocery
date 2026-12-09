import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { AppNotification, NotificationType } from '../lib/types-notification'

export function watchNotifications(
  homeId: string,
  onChange: (n: AppNotification[]) => void,
  onError: (e: Error) => void,
) {
  const q = query(
    collection(db, 'homes', homeId, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  return onSnapshot(q, (snap) => {
    onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification))
  }, onError)
}

export async function createNotification(
  homeId: string,
  type: NotificationType,
  actorUid: string,
  actorName: string,
  message: string,
) {
  await addDoc(collection(db, 'homes', homeId, 'notifications'), {
    homeId,
    type,
    actorUid,
    actorName,
    message,
    createdAt: serverTimestamp(),
    readBy: [actorUid],
  })
}

export async function markRead(homeId: string, notificationId: string, uid: string) {
  await updateDoc(doc(db, 'homes', homeId, 'notifications', notificationId), {
    readBy: arrayUnion(uid),
  })
}

export async function markAllRead(homeId: string, notifications: AppNotification[], uid: string) {
  const unread = notifications.filter((n) => !n.readBy.includes(uid))
  await Promise.all(unread.map((n) => markRead(homeId, n.id, uid)))
}
