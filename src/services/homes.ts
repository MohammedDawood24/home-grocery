import type { User } from 'firebase/auth'
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  arrayRemove,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../lib/firebase'
import { generateInviteCode } from '../lib/invite'
import type { Home } from '../lib/types'

const INVITE_TTL_MS = 48 * 60 * 60 * 1000

export function displayNameOf(user: User): string {
  return user.displayName || user.email || 'Me'
}

export function watchMyHomes(uid: string, onChange: (homes: Home[]) => void, onError: (e: Error) => void) {
  const q = query(collection(db, 'homes'), where('memberUids', 'array-contains', uid))
  const confirmed = new Set<string>()
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      // Skip a Home whose creation has not reached the server yet: security
      // rules for its lists read the Home doc, so listening early would fail.
      const homes = snap.docs
        .filter((d) => {
          if (!d.metadata.hasPendingWrites) confirmed.add(d.id)
          return confirmed.has(d.id)
        })
        .map((d) => ({ id: d.id, ...d.data() }) as Home)
      homes.sort((a, b) => a.name.localeCompare(b.name))
      onChange(homes)
    },
    onError,
  )
}

export async function createHome(user: User, input: { name: string; city: string; pincode: string }) {
  const ref = await addDoc(collection(db, 'homes'), {
    name: input.name.trim(),
    city: input.city.trim(),
    pincode: input.pincode.trim(),
    ownerUid: user.uid,
    memberUids: [user.uid],
    members: {
      [user.uid]: {
        role: 'owner',
        displayName: displayNameOf(user),
        photoURL: user.photoURL ?? null,
        joinedAt: serverTimestamp(),
      },
    },
    createdAt: serverTimestamp(),
  })
  // Give every new Home a first list so there is somewhere to add items.
  await addDoc(collection(db, 'homes', ref.id, 'lists'), {
    name: 'Weekly',
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function updateHomeSettings(homeId: string, input: { name: string; city: string; pincode: string }) {
  await updateDoc(doc(db, 'homes', homeId), {
    name: input.name.trim(),
    city: input.city.trim(),
    pincode: input.pincode.trim(),
  })
}

export async function createInvite(homeId: string, uid: string) {
  const code = generateInviteCode()
  const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_TTL_MS - 60_000)
  await setDoc(doc(db, 'invites', code), {
    homeId,
    createdBy: uid,
    createdAt: serverTimestamp(),
    expiresAt,
  })
  return { code, expiresAt: expiresAt.toDate() }
}

export async function joinHomeWithCode(code: string) {
  const call = httpsCallable<{ code: string }, { homeId: string; alreadyMember: boolean }>(functions, 'joinHome')
  const res = await call({ code: code.trim().toUpperCase() })
  return res.data
}

export async function setMemberRole(homeId: string, targetUid: string, role: string) {
  const call = httpsCallable<{ homeId: string; targetUid: string; role: string }, { success: boolean }>(
    functions,
    'setMemberRole',
  )
  await call({ homeId, targetUid, role })
}

export async function removeMember(homeId: string, targetUid: string) {
  const call = httpsCallable<{ homeId: string; targetUid: string }, { success: boolean }>(functions, 'removeMember')
  await call({ homeId, targetUid })
}

export async function transferOwnership(homeId: string, newOwnerUid: string) {
  const call = httpsCallable<{ homeId: string; newOwnerUid: string }, { success: boolean }>(
    functions,
    'transferOwnership',
  )
  await call({ homeId, newOwnerUid })
}

export async function deleteHome(homeId: string) {
  await deleteDoc(doc(db, 'homes', homeId))
}

export async function leaveHome(homeId: string, uid: string) {
  await updateDoc(doc(db, 'homes', homeId), {
    memberUids: arrayRemove(uid),
    [`members.${uid}`]: deleteField(),
  })
}

export async function updateDisplayName(homeId: string, uid: string, displayName: string) {
  await updateDoc(doc(db, 'homes', homeId), {
    [`members.${uid}.displayName`]: displayName.trim(),
  })
}
