import type { User } from 'firebase/auth'
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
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

export async function joinHomeWithCode(code: string, user: User) {
  const trimmed = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{6}$/.test(trimmed)) throw new Error('Invite codes are 6 letters or digits.')

  return runTransaction(db, async (tx) => {
    const inviteRef = doc(db, 'invites', trimmed)
    const invite = await tx.get(inviteRef)
    if (!invite.exists()) throw new Error('That code does not exist.')

    const data = invite.data()!
    if (data.usedBy) throw new Error('That code has already been used.')
    const expiresAt = data.expiresAt as Timestamp
    if (expiresAt.toMillis() < Date.now()) throw new Error('That code has expired.')

    const homeRef = doc(db, 'homes', data.homeId)
    const home = await tx.get(homeRef)
    if (!home.exists()) throw new Error('That Home no longer exists.')

    const memberUids = (home.get('memberUids') as string[]) ?? []
    if (memberUids.includes(user.uid)) {
      return { homeId: home.id, alreadyMember: true }
    }

    tx.update(homeRef, {
      memberUids: arrayUnion(user.uid),
      [`members.${user.uid}`]: {
        role: 'member',
        displayName: displayNameOf(user),
        photoURL: user.photoURL ?? null,
        joinedAt: serverTimestamp(),
      },
    })
    tx.update(inviteRef, { usedBy: user.uid, usedAt: serverTimestamp() })
    return { homeId: home.id, alreadyMember: false }
  })
}

export async function setMemberRole(homeId: string, targetUid: string, role: string) {
  await updateDoc(doc(db, 'homes', homeId), {
    [`members.${targetUid}.role`]: role,
  })
}

export async function removeMember(homeId: string, targetUid: string) {
  await updateDoc(doc(db, 'homes', homeId), {
    memberUids: arrayRemove(targetUid),
    [`members.${targetUid}`]: deleteField(),
  })
}

export async function transferOwnership(homeId: string, callerUid: string, newOwnerUid: string) {
  await updateDoc(doc(db, 'homes', homeId), {
    ownerUid: newOwnerUid,
    [`members.${newOwnerUid}.role`]: 'owner',
    [`members.${callerUid}.role`]: 'admin',
  })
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
