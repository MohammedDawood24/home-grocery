import type { Timestamp } from 'firebase/firestore'

export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export interface Member {
  role: Role
  displayName: string
  photoURL: string | null
  joinedAt?: Timestamp | null
}

export interface Home {
  id: string
  name: string
  city: string
  pincode: string
  ownerUid: string
  memberUids: string[]
  members: Record<string, Member>
  createdAt?: Timestamp | null
}

export interface GroceryList {
  id: string
  name: string
  createdBy: string
  createdAt?: Timestamp | null
  /** True once every item on the list is bought. Unticking or adding an item reopens it. */
  closed?: boolean
  closedBy?: Person | null
  closedAt?: Timestamp | null
}

export interface Person {
  uid: string
  name: string
}

export interface Item {
  id: string
  name: string
  quantity: number
  unit: Unit
  category: Category
  note: string
  /** Last known unit price in ₹, filled from the price book or typed in. */
  price?: number | null
  /** Unit the price is for, as printed on the bill (kg, pc, …). */
  priceUnit?: string | null
  /** Shop that price came from. */
  priceStore?: string | null
  checked: boolean
  addedBy: Person
  addedAt?: Timestamp | null
  checkedBy?: Person | null
  checkedAt?: Timestamp | null
}

export const UNITS = ['pc', 'kg', 'g', 'l', 'ml', 'packet', 'dozen', 'bunch'] as const
export type Unit = (typeof UNITS)[number]

// Listed in rough store-aisle order so a shopper walks the shop once.
export const CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Dairy',
  'Bakery',
  'Staples',
  'Spices',
  'Snacks',
  'Beverages',
  'Frozen',
  'Meat & Fish',
  'Personal care',
  'Cleaning',
  'Other',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface FavoriteItem {
  id: string
  name: string
  quantity: number
  unit: Unit
  category: Category
  note: string
}

export interface ShoppingSession {
  uid: string
  name: string
  startedAt?: Timestamp | null
}
