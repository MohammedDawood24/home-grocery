import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { CommunityPrice } from '../lib/types-bill'

// Community price book: prices from saved bills, shared with every home in
// the same pincode. Stored at communityPrices/{pincode}/items/{homeId}_{item}_{shop},
// so each home keeps one latest price per item per shop.

/** Indian pincodes are 6 digits and never start with 0. */
export function isValidPincode(pincode: string | undefined | null): pincode is string {
  return !!pincode && /^[1-9]\d{5}$/.test(pincode)
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'x'

/** Share a saved bill's prices with homes in the same pincode. */
export async function publishCommunityPrices(
  home: { id: string; pincode: string },
  uid: string,
  bill: { storeName: string; date: string; items: { name: string; unitPrice: number; unit: string }[] },
  purchaseId: string,
) {
  if (!isValidPincode(home.pincode)) return
  const storeName = bill.storeName.trim()
  const items = collection(db, 'communityPrices', home.pincode, 'items')
  await Promise.all(
    bill.items
      .filter((i) => i.name.trim() && i.unitPrice > 0 && i.unitPrice < 1_000_000)
      .map((i) =>
        setDoc(doc(items, `${home.id}_${slug(i.name)}_${slug(storeName)}`), {
          name: i.name.trim().slice(0, 200),
          unitPrice: i.unitPrice,
          unit: (i.unit ?? '').slice(0, 20),
          storeName: bill.storeName,
          date: bill.date,
          homeId: home.id,
          uid,
          purchaseId,
          updatedAt: serverTimestamp(),
        }),
      ),
  )
}

/**
 * Remember which Home this user is looking at. Security rules read it to let
 * them see community prices for that Home's pincode only.
 */
async function setActiveHome(uid: string, homeId: string) {
  await setDoc(doc(db, 'users', uid), { activeHomeId: homeId }, { merge: true })
}

/** Latest community prices for a pincode, leaving out this home's own bills. */
export function watchCommunityPrices(
  uid: string,
  home: { id: string; pincode: string },
  onChange: (prices: CommunityPrice[]) => void,
  onError: (e: Error) => void,
) {
  if (!isValidPincode(home.pincode)) {
    onChange([])
    return () => {}
  }
  let unsub: (() => void) | null = null
  let stopped = false
  setActiveHome(uid, home.id)
    .then(() => {
      if (stopped) return
      const q = query(collection(db, 'communityPrices', home.pincode, 'items'), orderBy('date', 'desc'), limit(1000))
      unsub = onSnapshot(
        q,
        (snap) =>
          onChange(
            snap.docs
              .map((d) => ({ id: d.id, ...d.data() }) as CommunityPrice)
              .filter((p) => p.homeId !== home.id),
          ),
        onError,
      )
    })
    .catch(onError)
  return () => {
    stopped = true
    unsub?.()
  }
}
