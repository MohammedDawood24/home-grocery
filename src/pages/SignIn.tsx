import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../context/I18nContext'
import { firebaseConfigured } from '../lib/firebase'

export function SignIn() {
  const { signInWithGoogle, signInAsTestUser } = useAuth()
  const { t } = useI18n()
  const [testEmail, setTestEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-sm flex-col justify-center px-6">
      <img src="/favicon.svg" alt="" className="mx-auto mb-6 h-20 w-20" />
      <h1 className="text-center text-3xl font-bold">{t('appName')}</h1>
      <p className="mt-2 text-center text-slate-600 dark:text-slate-300">
        {t('signInTagline')}
      </p>

      {!firebaseConfigured && (
        <p className="mt-6 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          {t('firebaseNotConfigured')}
        </p>
      )}

      <button
        className="btn-primary mt-8 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            await signInWithGoogle()
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <span aria-hidden className="rounded bg-white px-1.5 font-bold text-brand-700">
          G
        </span>
        {t('continueWithGoogle')}
      </button>
      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}

      {signInAsTestUser && (
        <form
          className="mt-8 grid gap-2 border-t border-dashed border-slate-300 pt-6"
          onSubmit={(e) => {
            e.preventDefault()
            const email = testEmail.trim()
            const name = email.split('@')[0]
            signInAsTestUser(email, name.charAt(0).toUpperCase() + name.slice(1)).catch((err: Error) => setError(err.message))
          }}
        >
          <p className="text-xs font-medium text-slate-500 uppercase">{t('emulatorTestSignIn')}</p>
          <input className="input" type="email" required placeholder="ayesha@example.com" aria-label="Test email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
          <button className="btn-secondary">{t('signInAsTestUser')}</button>
        </form>
      )}
    </div>
  )
}
