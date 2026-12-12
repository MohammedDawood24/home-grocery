import { collection, collectionGroup, getCountFromServer, getDocs, type Timestamp } from 'firebase/firestore'
import { adminDb } from './firebase'

export interface Ranked {
  label: string
  value: number
  hint?: string
}

export interface PriceRow {
  name: string
  unit: string
  homes: number
  min: number
  max: number
  avg: number
  cheapestStore: string
}

export interface RecentHome {
  id: string
  name: string
  city: string
  members: number
  createdAt: Date | null
}

export interface Report {
  generatedAt: Date
  totals: {
    homes: number
    users: number
    lists: number
    items: number
    bills: number
    spend: number
    favorites: number
    pricedItems: number
    invites: number
    invitesUsed: number
  }
  lists: { active: number; completed: number; empty: number }
  items: { pending: number; bought: number }
  roles: Ranked[]
  cities: Ranked[]
  popularItems: Ranked[]
  categories: Ranked[]
  stores: Ranked[]
  billsByMonth: Ranked[]
  prices: PriceRow[]
  recentHomes: RecentHome[]
}

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())

function rank(counts: Map<string, number>, limit = 10): Ranked[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, value]) => ({ label, value }))
}

function bump(m: Map<string, number>, key: string, by = 1) {
  m.set(key, (m.get(key) ?? 0) + by)
}

/**
 * Reads every Home's data with collection-group queries and folds it into one
 * report. Fine at family scale (a few thousand docs); a large deployment would
 * move this into a scheduled Cloud Function that writes precomputed stats.
 */
export async function loadReport(): Promise<Report> {
  const [homesSnap, listsSnap, itemsSnap, purchasesSnap, priceSnap, invitesSnap, favCount] = await Promise.all([
    getDocs(collection(adminDb, 'homes')),
    getDocs(collectionGroup(adminDb, 'lists')),
    getDocs(collectionGroup(adminDb, 'items')),
    getDocs(collectionGroup(adminDb, 'purchases')),
    getDocs(collectionGroup(adminDb, 'priceBook')),
    getDocs(collection(adminDb, 'invites')),
    getCountFromServer(collectionGroup(adminDb, 'favorites')),
  ])

  // Homes, users, roles, cities
  const users = new Set<string>()
  const roles = new Map<string, number>()
  const cities = new Map<string, number>()
  const recentHomes: RecentHome[] = []
  for (const d of homesSnap.docs) {
    const h = d.data() as {
      name?: string
      city?: string
      memberUids?: string[]
      members?: Record<string, { role?: string }>
      createdAt?: Timestamp | null
    }
    for (const uid of h.memberUids ?? []) users.add(uid)
    for (const m of Object.values(h.members ?? {})) bump(roles, m.role ?? 'member')
    bump(cities, h.city?.trim() ? titleCase(normalize(h.city)) : 'Not set')
    recentHomes.push({
      id: d.id,
      name: h.name ?? '(unnamed)',
      city: h.city ?? '',
      members: h.memberUids?.length ?? 0,
      createdAt: h.createdAt?.toDate?.() ?? null,
    })
  }
  recentHomes.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))

  // Items, grouped by their list to tell active from completed lists
  const perList = new Map<string, { total: number; checked: number }>()
  const popular = new Map<string, number>()
  const categories = new Map<string, number>()
  let bought = 0
  for (const d of itemsSnap.docs) {
    const listPath = d.ref.parent.parent?.path
    // Only count items that live under homes/{id}/lists/{id}/items.
    if (!listPath || !listPath.startsWith('homes/')) continue
    const it = d.data() as { name?: string; category?: string; checked?: boolean }
    const stat = perList.get(listPath) ?? { total: 0, checked: 0 }
    stat.total++
    if (it.checked) {
      stat.checked++
      bought++
    }
    perList.set(listPath, stat)
    if (it.name) bump(popular, titleCase(normalize(it.name)))
    bump(categories, it.category ?? 'Other')
  }

  let active = 0
  let completed = 0
  let empty = 0
  for (const l of listsSnap.docs) {
    const s = perList.get(l.ref.path)
    if (!s || s.total === 0) empty++
    else if (s.checked === s.total) completed++
    else active++
  }

  // Bills
  const stores = new Map<string, number>()
  const months = new Map<string, number>()
  let spend = 0
  for (const d of purchasesSnap.docs) {
    const p = d.data() as { storeName?: string; total?: number; date?: string; uploadedAt?: Timestamp | null }
    spend += Number(p.total) || 0
    bump(stores, p.storeName?.trim() ? titleCase(normalize(p.storeName)) : 'Unknown')
    const when = p.date && /^\d{4}-\d{2}/.test(p.date) ? p.date.slice(0, 7) : p.uploadedAt?.toDate?.().toISOString().slice(0, 7)
    if (when) bump(months, when)
  }
  const billsByMonth = [...months.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([label, value]) => ({ label, value }))

  // Price book across all homes, grouped by item name and unit
  const priceGroups = new Map<string, { name: string; unit: string; homes: Set<string>; prices: { p: number; store: string }[] }>()
  for (const d of priceSnap.docs) {
    const homeId = d.ref.parent.parent?.id ?? ''
    const e = d.data() as { name?: string; lastPrice?: { unitPrice?: number; unit?: string; storeName?: string } }
    const price = Number(e.lastPrice?.unitPrice)
    if (!e.name || !Number.isFinite(price) || price <= 0) continue
    const unit = e.lastPrice?.unit ?? ''
    const key = `${normalize(e.name)}|${unit}`
    const g = priceGroups.get(key) ?? { name: titleCase(normalize(e.name)), unit, homes: new Set(), prices: [] }
    g.homes.add(homeId)
    g.prices.push({ p: price, store: e.lastPrice?.storeName ?? '' })
    priceGroups.set(key, g)
  }
  const prices: PriceRow[] = [...priceGroups.values()]
    .map((g) => {
      const cheapest = g.prices.reduce((a, b) => (b.p < a.p ? b : a))
      return {
        name: g.name,
        unit: g.unit,
        homes: g.homes.size,
        min: cheapest.p,
        max: Math.max(...g.prices.map((x) => x.p)),
        avg: g.prices.reduce((s, x) => s + x.p, 0) / g.prices.length,
        cheapestStore: cheapest.store,
      }
    })
    .sort((a, b) => b.homes - a.homes || a.name.localeCompare(b.name))
    .slice(0, 25)

  const invitesUsed = invitesSnap.docs.filter((d) => 'usedBy' in d.data()).length

  return {
    generatedAt: new Date(),
    totals: {
      homes: homesSnap.size,
      users: users.size,
      lists: listsSnap.size,
      items: itemsSnap.size,
      bills: purchasesSnap.size,
      spend,
      favorites: favCount.data().count,
      pricedItems: priceSnap.size,
      invites: invitesSnap.size,
      invitesUsed,
    },
    lists: { active, completed, empty },
    items: { pending: itemsSnap.size - bought, bought },
    roles: rank(roles),
    cities: rank(cities),
    popularItems: rank(popular, 15),
    categories: rank(categories, 13),
    stores: rank(stores),
    billsByMonth,
    prices,
    recentHomes: recentHomes.slice(0, 10),
  }
}
