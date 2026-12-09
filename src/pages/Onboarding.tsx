import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useUser } from '../context/AuthContext'
import { useHome } from '../context/HomeContext'
import { createHome, joinHomeWithCode } from '../services/homes'

/** Create a Home or join one with an invite code. */
export function Onboarding() {
  const user = useUser()
  const { homes, switchHome } = useHome()
  const navigate = useNavigate()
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
    } catch (e) {
      setError((e as Error).message)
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
    run(async () => (await joinHomeWithCode(code)).homeId)
  }

  return (
    <div className="pt-safe pb-safe mx-auto max-w-sm px-6 py-10">
      {homes.length > 0 && (
        <button className="mb-4 text-sm text-brand-700" onClick={() => navigate(-1)}>
          ← Back
        </button>
      )}
      <h1 className="text-2xl font-bold">{firstName ? `Hi ${firstName}!` : 'Welcome!'}</h1>
      <p className="mt-1 text-slate-600 dark:text-slate-300">Create a Home for your household, or join one you were invited to.</p>

      <div className="mt-6 grid gap-3">
        <button
          className={`card text-left ${activeMode === 'create' ? 'border-brand-600 ring-2 ring-brand-100' : ''}`}
          onClick={() => setMode('create')}
        >
          <div className="text-2xl">🏠</div>
          <div className="mt-1 font-semibold">Create a Home</div>
          <div className="text-sm text-slate-500">You become the owner and can invite family.</div>
        </button>
        <button
          className={`card text-left ${activeMode === 'join' ? 'border-brand-600 ring-2 ring-brand-100' : ''}`}
          onClick={() => setMode('join')}
        >
          <div className="text-2xl">🔑</div>
          <div className="mt-1 font-semibold">Join with a code</div>
          <div className="text-sm text-slate-500">Enter the 6-character code someone shared with you.</div>
        </button>
      </div>

      {activeMode === 'create' && (
        <form className="mt-6 grid gap-4" onSubmit={onCreate}>
          <div>
            <label className="label" htmlFor="home-name">
              Home name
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
                City
              </label>
              <input id="home-city" className="input" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="home-pin">
                Pincode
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
            {busy ? 'Creating…' : 'Create Home'}
          </button>
        </form>
      )}

      {activeMode === 'join' && (
        <form className="mt-6 grid gap-4" onSubmit={onJoin}>
          <div>
            <label className="label" htmlFor="join-code">
              Invite code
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
            {busy ? 'Joining…' : 'Join Home'}
          </button>
        </form>
      )}

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
    </div>
  )
}
