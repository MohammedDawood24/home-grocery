import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

type Role = 'owner' | 'admin' | 'member' | 'viewer';

initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 5, invoker: 'public' });

const db = getFirestore();

/**
 * Join a Home with an invite code.
 *
 * Clients can never edit a Home's memberUids directly (see firestore.rules),
 * so this function is the only way to become a member. Codes are single use
 * and expire after 48 hours.
 */
export const joinHome = onCall<{ code?: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');

  const code = String(request.data?.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'Invite codes are 6 letters or digits.');
  }

  const token = request.auth!.token;
  const displayName = (token.name as string | undefined) ?? (token.email as string | undefined) ?? 'Member';
  const photoURL = (token.picture as string | undefined) ?? null;

  return db.runTransaction(async (tx) => {
    const inviteRef = db.doc(`invites/${code}`);
    const invite = await tx.get(inviteRef);
    if (!invite.exists) throw new HttpsError('not-found', 'That code does not exist.');

    const data = invite.data()!;
    const expiresAt = data.expiresAt as Timestamp;
    if (data.usedBy) throw new HttpsError('failed-precondition', 'That code has already been used.');
    if (expiresAt.toMillis() < Date.now()) throw new HttpsError('deadline-exceeded', 'That code has expired.');

    const homeRef = db.doc(`homes/${data.homeId}`);
    const home = await tx.get(homeRef);
    if (!home.exists) throw new HttpsError('not-found', 'That Home no longer exists.');

    const memberUids = (home.get('memberUids') as string[]) ?? [];
    if (memberUids.includes(uid)) {
      return { homeId: home.id, alreadyMember: true };
    }

    tx.update(homeRef, {
      memberUids: FieldValue.arrayUnion(uid),
      [`members.${uid}`]: {
        role: 'member',
        displayName,
        photoURL,
        joinedAt: FieldValue.serverTimestamp(),
      },
    });
    tx.update(inviteRef, { usedBy: uid, usedAt: FieldValue.serverTimestamp() });
    return { homeId: home.id, alreadyMember: false };
  });
});

export const setMemberRole = onCall<{ homeId?: string; targetUid?: string; role?: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');

  const { homeId, targetUid, role } = request.data ?? {};
  if (!homeId || !targetUid || !role) {
    throw new HttpsError('invalid-argument', 'homeId, targetUid and role are required.');
  }
  const validRoles: Role[] = ['admin', 'member', 'viewer'];
  if (!validRoles.includes(role as Role)) {
    throw new HttpsError('invalid-argument', `Role must be one of: ${validRoles.join(', ')}`);
  }

  const homeRef = db.doc(`homes/${homeId}`);
  const home = await homeRef.get();
  if (!home.exists) throw new HttpsError('not-found', 'Home not found.');

  const data = home.data()!;
  if (data.ownerUid !== uid) {
    throw new HttpsError('permission-denied', 'Only the owner can change roles.');
  }
  if (targetUid === uid) {
    throw new HttpsError('invalid-argument', 'You cannot change your own role.');
  }
  if (!(data.memberUids as string[]).includes(targetUid)) {
    throw new HttpsError('not-found', 'That person is not a member of this Home.');
  }

  await homeRef.update({ [`members.${targetUid}.role`]: role });
  return { success: true };
});

export const removeMember = onCall<{ homeId?: string; targetUid?: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');

  const { homeId, targetUid } = request.data ?? {};
  if (!homeId || !targetUid) {
    throw new HttpsError('invalid-argument', 'homeId and targetUid are required.');
  }

  const homeRef = db.doc(`homes/${homeId}`);
  const home = await homeRef.get();
  if (!home.exists) throw new HttpsError('not-found', 'Home not found.');

  const data = home.data()!;
  if (data.ownerUid !== uid) {
    throw new HttpsError('permission-denied', 'Only the owner can remove members.');
  }
  if (targetUid === uid) {
    throw new HttpsError('invalid-argument', 'The owner cannot be removed.');
  }
  if (!(data.memberUids as string[]).includes(targetUid)) {
    throw new HttpsError('not-found', 'That person is not a member of this Home.');
  }

  await homeRef.update({
    memberUids: FieldValue.arrayRemove(targetUid),
    [`members.${targetUid}`]: FieldValue.delete(),
  });
  return { success: true };
});

export const transferOwnership = onCall<{ homeId?: string; newOwnerUid?: string }>(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');

  const { homeId, newOwnerUid } = request.data ?? {};
  if (!homeId || !newOwnerUid) {
    throw new HttpsError('invalid-argument', 'homeId and newOwnerUid are required.');
  }
  if (newOwnerUid === uid) {
    throw new HttpsError('invalid-argument', 'You are already the owner.');
  }

  const homeRef = db.doc(`homes/${homeId}`);
  const home = await homeRef.get();
  if (!home.exists) throw new HttpsError('not-found', 'Home not found.');

  const data = home.data()!;
  if (data.ownerUid !== uid) {
    throw new HttpsError('permission-denied', 'Only the owner can transfer ownership.');
  }
  if (!(data.memberUids as string[]).includes(newOwnerUid)) {
    throw new HttpsError('not-found', 'That person is not a member of this Home.');
  }

  await homeRef.update({
    ownerUid: newOwnerUid,
    [`members.${newOwnerUid}.role`]: 'owner',
    [`members.${uid}.role`]: 'admin',
  });
  return { success: true };
});
