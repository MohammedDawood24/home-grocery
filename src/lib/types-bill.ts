import type { Timestamp } from 'firebase/firestore'

export interface Purchase {
  id: string
  homeId: string
  storeName: string
  date: string
  items: PurchaseItem[]
  total: number
  uploadedBy: { uid: string; name: string }
  uploadedAt?: Timestamp | null
}

export interface PurchaseItem {
  name: string
  quantity: number
  unit: string
  unitPrice: number
  lineTotal: number
}

export interface PriceEntry {
  storeName: string
  unitPrice: number
  unit: string
  date: string
  purchaseId: string
}

/** A bill price shared with other homes in the same pincode. */
export interface CommunityPrice {
  id: string
  name: string
  unitPrice: number
  unit: string
  storeName: string
  date: string
  homeId: string
  uid: string
  purchaseId: string
}
