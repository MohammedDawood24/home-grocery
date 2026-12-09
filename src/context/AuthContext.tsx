import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup, signInWithRedirect, 
  signOut,
  type User,
} from 'firebase/auth'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { auth, googleProvider, useEmulators } from '../lib/firebase'

interface AuthState {
  user: User | null
  loading: boolean
  signInWithGoogle: () => Promise<void>
  signOutUser: () => Promise<void>
  /** Emulator only: sign in as a fake Google user without leaving the app. */
  signInAsTestUser?: (email: string, name: string) => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setLoading(false)
      }),
    [],
  )

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      async signInWithGoogle() {
        try {
          await signInWithPopup(auth, googleProvider)
        } catch (e) {
          // Installed PWAs on some phones block popups; fall back to a redirect.
          const code = (e as { code?: string }).code
          if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
            await signInWithRedirect(auth, googleProvider)
            return
          }
          throw e
        }
      },
      async signOutUser() {
        await signOut(auth)
      },
      signInAsTestUser: useEmulators
        ? async (email, name) => {
            // The Auth emulator accepts unsigned ID tokens as JSON.
            const idToken = JSON.stringify({ sub: email, email, name, email_verified: true })
            await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
          }
        : undefined,
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** For components rendered only when signed in. */
export function useUser(): User {
  const { user } = useAuth()
  if (!user) throw new Error('useUser called while signed out')
  return user
}
