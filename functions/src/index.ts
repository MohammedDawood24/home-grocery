import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 });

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
