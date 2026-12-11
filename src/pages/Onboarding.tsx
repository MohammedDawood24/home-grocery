import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUser } from '../context/AuthContext'
import { useHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { createHome, joinHomeWithCode } from '../services/homes'

export function Onboarding() {
  const user = useUser()
  const { homes, switchHome } = useHome()
  const navigate = useNavigate()
  const { t } = useI18n()
  const [mode, setMode] = useState<'create' | 'join' | null>(null)
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [pincode, setPincode] = useState('')
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const firstName = (user.displayName ?? '').split(' ')[0]
  const activeMode = mode ?? (code ? 'join' : null)

  async function run(fn: () => Promise<string>) {
    setBusy(true)
    setError(null)
    try {
      const homeId = await fn()
      switchHome(homeId)
      navigate('/', { replace: true })
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string }
      if (err.code === 'permission-denied') {
        setError('Permission denied. Please ask the home owner to update the app.')
      } else if (err.code === 'not-found') {
        setError('That Home no longer exists.')
      } else if (err.code === 'unavailable' || err.message?.includes('Failed to fetch')) {
        setError('Could not reach the server. Please check your internet connection and try again.')
      } else {
        setError(err.message ?? 'Something went wrong.')
      }
    } finally {
      setBusy(false)
    }
  }

  const onCreate = (e: FormEvent) => {
    e.preventDefault()
    run(() => createHome(user, { name, city, pincode }))
  }

  const onJoin = (e: FormEvent) => {
    e.preventDefault()
    run(async () => (await joinHomeWithCode(code, user)).homeId)
  }

  return (
    <div className="pt-safe pb-safe mx-auto max-w-sm px-6 py-10">
      {homes.length > 0 && (
        <button className="mb-4 text-sm text-brand-700" onClick={() => navigate(-1)}>
          {t('back')}
        </button>
      )}
      <h1 className="text-2xl font-bold">{firstName ? t('hiName', { name: firstName }) : t('welcome')}</h1>
      <p className="mt-1 text-slate-600 dark:text-slate-300">{t('onboardingSubtitle')}</p>

      <div className="mt-6 grid gap-3">
        <button
          className={`card text-left ${activeMode === 'create' ? 'border-brand-600 ring-2 ring-brand-100' : ''}`}
          onClick={() => setMode('create')}
        >
          <div className="text-2xl">🏠</div>
          <div className="mt-1 font-semibold">{t('createAHome')}</div>
          <div className="text-sm text-slate-500">{t('createHomeDesc')}</div>
        </button>
        <button
          className={`card text-left ${activeMode === 'join' ? 'border-brand-600 ring-2 ring-brand-100' : ''}`}
          onClick={() => setMode('join')}
        >
          <div className="text-2xl">🔑</div>
          <div className="mt-1 font-semibold">{t('joinWithCode')}</div>
          <div className="text-sm text-slate-500">{t('joinCodeDesc')}</div>
        </button>
      </div>

      {activeMode === 'create' && (
        <form className="mt-6 grid gap-4" onSubmit={onCreate}>
          <div>
            <label className="label" htmlFor="home-name">
              {t('homeName')}
            </label>
            <input
              id="home-name"
              className="input"
              required
              maxLength={60}
              placeholder="Dawood's Flat"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="home-city">
                {t('city')}
              </label>
              <input id="home-city" className="input" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="home-pin">
                {t('pincode')}
              </label>
              <input
                id="home-pin"
                className="input"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          </div>
          <button className="btn-primary" disabled={busy || !name.trim()}>
            {busy ? t('creating') : t('createHome')}
          </button>
        </form>
      )}

      {activeMode === 'join' && (
        <form className="mt-6 grid gap-4" onSubmit={onJoin}>
          <div>
            <label className="label" htmlFor="join-code">
              {t('inviteCode')}
            </label>
            <input
              id="join-code"
              className="input text-center font-mono text-2xl tracking-[0.4em] uppercase"
              required
              autoComplete="off"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </div>
          <button className="btn-primary" disabled={busy || code.length !== 6}>
            {busy ? t('joining') : t('joinHome')}
          </button>
        </form>
      )}

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
    </div>
  )
}
