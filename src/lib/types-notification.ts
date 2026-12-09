import type { Timestamp } from 'firebase/firestore'

export type NotificationType = 'items_added' | 'shopping_started' | 'shopping_done' | 'bill_uploaded' | 'member_joined'

export interface AppNotification {
  id: string
  homeId: string
  type: NotificationType
  actorName: string
  actorUid: string
  message: string
  createdAt?: Timestamp | null
  readBy: string[]
}
