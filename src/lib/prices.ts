import type { CommunityPrice, PriceEntry } from './types-bill'

// Price check, MVP version: open each store's search page for the item.
// Live prices from the Amazon Creators API and Flipkart Affiliate API come in
// Phase 2, through a Cloud Function so API keys never reach the phone.

/** Search text for an item: the brand note first, then the name. */
export function compareQuery(item: { name: string; note: string }) {
  return [item.note, item.name].filter(Boolean).join(' ')
}

export interface StoreLink {
  store: 'Amazon' | 'Flipkart'
  url: string
}

export function storeSearchLinks(query: string): StoreLink[] {
  const q = encodeURIComponent(query.trim())
  return [
    { store: 'Amazon', url: `https://www.amazon.in/s?k=${q}` },
    { store: 'Flipkart', url: `https://www.flipkart.com/search?q=${q}` },
  ]
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

/** ₹ with Indian digit grouping, e.g. ₹1,25,000. */
export function formatINR(amount: number): string {
  return inr.format(amount)
}

export type PriceBook = Record<string, { name: string; lastPrice: PriceEntry }>

export interface PriceMatch {
  name: string
  lastPrice: PriceEntry
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((w) => w.length > 1 && !/^\d+(ml|l|ltr|litre|liter|g|gm|gms|kg|pc|pcs)?$/.test(w))

// Bills spell plurals loosely ("Onions" vs "Onion"), so compare word stems.
const stem = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)

/**
 * The price book entry that best matches an item name, or null.
 * Bills print long names ("AMUL TAAZA MILK 500ML") and people type short ones
 * ("Milk"), so a match needs every word of the typed name in the bill name,
 * or the other way round. The brand note breaks ties, then the latest date.
 */
export function findPrice(book: PriceBook, name: string, note = ''): PriceMatch | null {
  const nameWords = words(name).map(stem)
  if (nameWords.length === 0) return null
  const noteWords = words(note).map(stem)

  let best: { entry: PriceMatch; score: number } | null = null
  for (const entry of Object.values(book)) {
    if (!entry?.name || !entry.lastPrice || !(entry.lastPrice.unitPrice > 0)) continue
    const score = matchScore(entry.name, nameWords, noteWords)
    if (score == null) continue
    if (
      !best ||
      score > best.score ||
      (score === best.score && entry.lastPrice.date > best.entry.lastPrice.date)
    ) {
      best = { entry, score }
    }
  }
  return best?.entry ?? null
}

/**
 * How well a bill name matches a typed name, or null for no match.
 * A match needs every typed word in the bill name, or the other way round.
 * An exact name beats a longer bill name; each matching brand word adds weight.
 */
function matchScore(billName: string, nameWords: string[], noteWords: string[]): number | null {
  const bookWords = new Set(words(billName).map(stem))
  const typedInBook = nameWords.every((w) => bookWords.has(w))
  const bookInTyped = bookWords.size > 0 && [...bookWords].every((w) => nameWords.includes(w))
  if (!typedInBook && !bookInTyped) return null
  const exact = typedInBook && bookInTyped ? 10 : 0
  const brand = noteWords.filter((w) => bookWords.has(w)).length * 3
  return exact + brand
}

/**
 * Prices other homes in the same pincode paid for an item, best match first,
 * one per shop (the latest), at most `max`.
 */
export function findCommunityPrices(prices: CommunityPrice[], name: string, note = '', max = 5): CommunityPrice[] {
  const nameWords = words(name).map(stem)
  if (nameWords.length === 0) return []
  const noteWords = words(note).map(stem)

  const scored: { p: CommunityPrice; score: number }[] = []
  for (const p of prices) {
    if (!p?.name || !(p.unitPrice > 0)) continue
    const score = matchScore(p.name, nameWords, noteWords)
    if (score != null) scored.push({ p, score })
  }
  scored.sort((a, b) => b.score - a.score || b.p.date.localeCompare(a.p.date))

  const seen = new Set<string>()
  const out: CommunityPrice[] = []
  for (const { p } of scored) {
    const shop = p.storeName.trim().toLowerCase()
    if (seen.has(shop)) continue
    seen.add(shop)
    out.push(p)
    if (out.length >= max) break
  }
  return out
}

/** A community price in the shape of a price book match. */
export function communityMatch(p: CommunityPrice | undefined): PriceMatch | null {
  return p
    ? { name: p.name, lastPrice: { storeName: p.storeName, unitPrice: p.unitPrice, unit: p.unit, date: p.date, purchaseId: p.purchaseId } }
    : null
}

/** Price fields to store on a list item, from a price book match. */
export function priceFields(match: PriceMatch | null) {
  return match
    ? { price: match.lastPrice.unitPrice, priceUnit: match.lastPrice.unit || null, priceStore: match.lastPrice.storeName || null }
    : { price: null, priceUnit: null, priceStore: null }
}

/**
 * Rough cost of an item: unit price × quantity when the units agree.
 * Bills often record loose items per piece, so a missing bill unit counts as "pc".
 */
export function estimateCost(item: { quantity: number; unit: string; price?: number | null; priceUnit?: string | null }): number | null {
  if (item.price == null) return null
  const billUnit = (item.priceUnit || 'pc').toLowerCase()
  if (billUnit === item.unit) return item.price * item.quantity
  if (billUnit === 'kg' && item.unit === 'g') return (item.price * item.quantity) / 1000
  if (billUnit === 'l' && item.unit === 'ml') return (item.price * item.quantity) / 1000
  if (billUnit === 'g' && item.unit === 'kg') return item.price * item.quantity * 1000
  if (billUnit === 'ml' && item.unit === 'l') return item.price * item.quantity * 1000
  return null
}

/** Letter pairs of a name, for spotting OCR typos ("Tomoto" vs "Tomato"). */
function bigrams(s: string): string[] {
  const t = s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  const out: string[] = []
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2))
  return out
}

function dice(a: string, b: string): number {
  const x = bigrams(a)
  const y = bigrams(b)
  if (!x.length || !y.length) return 0
  const pool = [...y]
  let hits = 0
  for (const g of x) {
    const i = pool.indexOf(g)
    if (i >= 0) {
      hits++
      pool.splice(i, 1)
    }
  }
  return (2 * hits) / (x.length + y.length)
}

/**
 * How likely a bill line and a list item are the same thing, or null.
 * Strongest: every word of one name is in the other (as price lookups use).
 * Then: most words shared. Last: names that are spelled almost alike.
 */
export function nameSimilarity(billName: string, itemName: string, itemNote = ''): number | null {
  const nameWords = words(itemName).map(stem)
  if (nameWords.length === 0) return null
  const strict = matchScore(billName, nameWords, words(itemNote).map(stem))
  if (strict != null) return 100 + strict

  const billWords = new Set(words(billName).map(stem))
  const shared = nameWords.filter((w) => billWords.has(w)).length
  const overlap = shared / Math.min(nameWords.length, billWords.size || 1)
  if (shared > 0 && overlap >= 0.5) return 50 + overlap * 10

  // OCR slips: every item word is in the bill, give or take a letter or two.
  const near = (w: string) => [...billWords].some((b) => w.length >= 4 && editDistance(w, b) <= (w.length >= 7 ? 2 : 1))
  if (nameWords.every(near)) return 40

  // Compare the item with each bill word and with the whole bill name.
  const spelled = Math.max(dice(billName, itemName), ...[...billWords].map((w) => dice(w, itemName)))
  if (spelled >= 0.75) return spelled * 40
  return null
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}
