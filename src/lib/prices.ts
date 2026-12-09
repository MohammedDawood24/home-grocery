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
