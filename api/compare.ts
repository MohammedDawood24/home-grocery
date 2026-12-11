// Vercel Function: GET /api/compare?q=amul+milk
// Reads the public Amazon.in and Flipkart search pages for an item and returns
// the first few products with prices. No paid API: it is plain page reading,
// so a store can change its page or block the request at any time. When that
// happens the store comes back with an error and the app shows a search link.

export interface OnlineOffer {
  title: string
  price: number
  url: string
}

export interface StoreResult {
  store: 'Amazon' | 'Flipkart'
  searchUrl: string
  offers: OnlineOffer[]
  error?: string
}

const MAX_OFFERS = 3
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9',
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', '#39': "'" }
function decode(s: string) {
  return s
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (ENTITIES[e]) return ENTITIES[e]
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
        return Number.isFinite(n) ? String.fromCodePoint(n) : m
      }
      return m
    })
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const toNumber = (s: string) => Number(s.replace(/,/g, ''))

async function fetchPage(url: string) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl.signal, redirect: 'follow' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

export function parseAmazon(html: string): OnlineOffer[] {
  const offers: OnlineOffer[] = []
  const cards = html.split('data-component-type="s-search-result"').slice(1)
  for (const card of cards) {
    if (/AdHolder|s-sponsored-label|>Sponsored</.test(card.slice(0, 4000))) continue
    const h2 = card.match(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/)
    const label = h2?.[1].match(/aria-label="([^"]+)"/)?.[1]
    const title = decode(label ?? h2?.[2] ?? '')
    const price = card.match(/class="a-offscreen">\s*₹\s*([\d,]+(?:\.\d+)?)/)?.[1]
    const href =
      card.match(/<a[^>]+href="(\/[^"]*\/dp\/[^"]+)"/)?.[1] ??
      card.match(/<a[^>]+class="[^"]*a-link-normal[^"]*"[^>]+href="(\/[^"]+)"/)?.[1]
    if (!title || !price) continue
    offers.push({
      title,
      price: toNumber(price),
      url: href ? `https://www.amazon.in${decode(href)}` : '',
    })
    if (offers.length >= MAX_OFFERS) break
  }
  return offers
}

export function parseFlipkart(html: string): OnlineOffer[] {
  const offers: OnlineOffer[] = []
  const seen = new Set<string>()
  // Each result card carries a data-id; class names change often, so use
  // only the product link, its title and the first ₹ amount in the card.
  const cards = html.split(/\sdata-id="/).slice(1)
  for (const card of cards) {
    const chunk = card.slice(0, 6000)
    const href = chunk.match(/href="(\/[^"]*\/p\/itm[^"]*)"/)?.[1]
    if (!href) continue
    const title = decode(
      chunk.match(/<a[^>]+title="([^"]+)"/)?.[1] ??
        chunk.match(/<img[^>]+alt="([^"]+)"/)?.[1] ??
        '',
    )
    const price = chunk.match(/>\s*₹\s*([\d,]+)\s*</)?.[1]
    if (!title || !price || seen.has(title)) continue
    seen.add(title)
    offers.push({ title, price: toNumber(price), url: `https://www.flipkart.com${decode(href)}` })
    if (offers.length >= MAX_OFFERS) break
  }
  return offers
}

async function lookup(
  store: StoreResult['store'],
  searchUrl: string,
  parse: (html: string) => OnlineOffer[],
): Promise<StoreResult> {
  try {
    const html = await fetchPage(searchUrl)
    const offers = parse(html)
    if (offers.length === 0) {
      const blocked = /captcha|robot check|api-services-support/i.test(html)
      return { store, searchUrl, offers, error: blocked ? 'blocked' : 'no-results' }
    }
    return { store, searchUrl, offers }
  } catch (e) {
    return { store, searchUrl, offers: [], error: e instanceof Error ? e.message : 'failed' }
  }
}

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80)
  if (!q) return Response.json({ error: 'Missing q' }, { status: 400 })
  const enc = encodeURIComponent(q)

  const results = await Promise.all([
    lookup('Amazon', `https://www.amazon.in/s?k=${enc}`, parseAmazon),
    lookup('Flipkart', `https://www.flipkart.com/search?q=${enc}`, parseFlipkart),
  ])

  const anyOffers = results.some((r) => r.offers.length > 0)
  return Response.json(
    { query: q, results },
    {
      headers: {
        // Cache good answers at Vercel's edge for 6 hours so repeat lookups
        // don't hit the stores; don't cache a failed round.
        'Cache-Control': anyOffers ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'no-store',
      },
    },
  )
}
