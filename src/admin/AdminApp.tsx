import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { firebaseConfigured } from '../lib/firebase'
import { AdminDashboard } from './AdminDashboard'
import { adminAuth, adminDb } from './firebase'

type Access = 'checking' | 'granted' | 'denied'

export default function AdminApp() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [access, setAccess] = useState<Access>('checking')
  const [accessError, setAccessError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'GharList Admin'
    return onAuthStateChanged(adminAuth, (u) => {
      setUser(u)
      setAccess('checking')
      setAccessError(null)
    })
  }, [])

  // A signed-in account gets in only if admins/{uid} exists in Firestore.
  useEffect(() => {
    if (!user) return
    let cancelled = false
    getDoc(doc(adminDb, 'admins', user.uid))
      .then((snap) => {
        if (!cancelled) setAccess(snap.exists() ? 'granted' : 'denied')
      })
      .catch((e: Error) => {
        if (cancelled) return
        setAccess('denied')
        setAccessError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  if (user === undefined) return <Centered>Loading…</Centered>
  if (!user) return <AdminLogin />
  if (access === 'checking') return <Centered>Checking access…</Centered>
  if (access === 'denied') {
    return (
      <Centered>
        <div className="card max-w-sm text-center">
          <p className="text-lg font-semibold text-red-600 dark:text-red-400">Not an admin</p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {user.email} is signed in but is not listed in the <code>admins</code> collection.
          </p>
          {accessError && <p className="mt-2 text-xs text-slate-500">{accessError}</p>}
          <button className="btn-secondary mt-4 w-full" onClick={() => signOut(adminAuth)}>
            Sign out
          </button>
        </div>
      </Centered>
    )
  }
  return <AdminDashboard email={user.email ?? ''} onSignOut={() => signOut(adminAuth)} />
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-full items-center justify-center p-6 text-slate-500">{children}</div>
}

function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="mx-auto flex min-h-full max-w-sm flex-col justify-center px-6">
      <img src="/favicon.svg" alt="" className="mx-auto mb-4 h-14 w-14" />
      <h1 className="text-center text-2xl font-bold">GharList Admin</h1>
      <p className="mt-1 text-center text-sm text-slate-500">Sign in to view reports</p>

      {!firebaseConfigured && (
        <p className="mt-6 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">Firebase is not configured.</p>
      )}

      <form
        className="mt-8 grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await signInWithEmailAndPassword(adminAuth, email.trim(), password)
          } catch (err) {
            const code = (err as { code?: string }).code ?? ''
            setError(
              code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found'
                ? 'Wrong email or password.'
                : code === 'auth/operation-not-allowed'
                  ? 'Email/Password sign-in is not enabled in Firebase Authentication.'
                  : code === 'auth/too-many-requests'
                    ? 'Too many attempts. Try again in a few minutes.'
                    : (err as Error).message,
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <div>
          <label className="label" htmlFor="admin-email">Email</label>
          <input id="admin-email" className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="admin-password">Password</label>
          <input id="admin-password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn-primary mt-2 w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        {error && <p className="text-center text-sm text-red-600">{error}</p>}
      </form>
    </div>
  )
}
