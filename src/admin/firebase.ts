import { getApp, getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { app as mainApp, useEmulators } from '../lib/firebase'

// The admin area runs on its own named Firebase app, so the admin's
// email/password session is kept apart from the household Google sign-in in
// the same browser. Signing in or out of /admin never touches the main app.
const NAME = 'admin'

export const adminApp = getApps().some((a) => a.name === NAME)
  ? getApp(NAME)
  : initializeApp(mainApp.options, NAME)

export const adminAuth = getAuth(adminApp)
export const adminDb = getFirestore(adminApp)

if (useEmulators) {
  connectAuthEmulator(adminAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(adminDb, '127.0.0.1', 8080)
}
