import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'

const env = import.meta.env

// Config comes from .env.local (git-ignored). See .env.example.
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const firebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)

export const useEmulators = env.VITE_USE_EMULATORS === 'true'

export const app = initializeApp(
  firebaseConfigured ? firebaseConfig : { apiKey: 'demo', projectId: 'demo-home-grocery', appId: 'demo' },
)

// App Check proves requests come from this app, so nobody can burn the free
// Gemini quota with the public API key. Firebase AI Logic rejects calls
// without a valid App Check token once enforcement is on ("App Check token
// is invalid"). reCAPTCHA v3 is free and works on the Spark plan.
// On localhost, set VITE_APPCHECK_DEBUG_TOKEN to a debug token registered in
// Firebase console > App Check > Apps > Manage debug tokens.
const recaptchaSiteKey = env.VITE_RECAPTCHA_SITE_KEY
if (firebaseConfigured && !useEmulators && recaptchaSiteKey) {
  if (env.VITE_APPCHECK_DEBUG_TOKEN) {
    ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      env.VITE_APPCHECK_DEBUG_TOKEN
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
}
export const appCheckConfigured = Boolean(recaptchaSiteKey)

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

// Offline persistence: lists keep working in a basement supermarket and sync
// when the phone is back online.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
