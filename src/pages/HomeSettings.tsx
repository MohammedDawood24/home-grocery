import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useActiveHome } from '../context/HomeContext'
import type { Role } from '../lib/types'
import { createInvite, deleteHome, leaveHome, removeMember, setMemberRole, transferOwnership, updateDisplayName, updateHomeSettings } from '../services/homes'

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' }

export function HomeSettings() {
  const { home, isAdmin, me, role } = useActiveHome()
  const isOwner = role === 'owner'
  const { signOutUser } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(home.name)
  const [city, setCity] = useState(home.city)
  const [pincode, setPincode] = useState(home.pincode)
  const [invite, setInvite] = useState<{ code: string; expiresAt: Date } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const members = Object.entries(home.members).sort(([, a], [, b]) => a.displayName.localeCompare(b.displayName))

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage(null)
    try {
      await fn()
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const onSave = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      await updateHomeSettings(home.id, { name, city, pincode })
      setMessage('Saved.')
    })
  }

  const inviteLink = invite ? `${location.origin}/join?code=${invite.code}` : ''
  const shareInvite = async () => {
    if (!invite) return
    const text = `Join "${home.name}" on GharList, our shared grocery list. Code: ${invite.code}\n${inviteLink}`
    if (navigator.share) await navigator.share({ text }).catch(() => undefined)
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-bold">Home</h1>

      <section className="card">
        <h2 className="mb-3 font-semibold">Members ({members.length})</h2>
        <ul className="grid gap-2">
          {members.map(([uid, m]) => (
            <li key={uid} className="flex items-center gap-3">
              {m.photoURL ? (
                <img src={m.photoURL} alt="" className="h-9 w-9 rounded-full" referrerPolicy="no-referrer" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800">
                  {m.displayName[0]?.toUpperCase()}
                </span>
              )}
              <span className="flex-1 truncate">
                {m.displayName}
                {uid === me.uid && <span className="text-slate-500"> (you)</span>}
              </span>
              {isOwner && uid !== me.uid ? (
                <div className="flex items-center gap-2">
                  <select
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                    value={m.role}
                    disabled={busy}
                    onChange={(e) =>
                      run(async () => {
                        await setMemberRole(home.id, uid, e.target.value)
                        setMessage(`${m.displayName} is now ${ROLE_LABEL[e.target.value as Role]}.`)
                      })
                    }
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    className="text-sm text-red-600 hover:text-red-800 dark:text-red-400"
                    disabled={busy}
                    onClick={() => {
                      if (!confirm(`Remove ${m.displayName} from "${home.name}"?`)) return
                      run(async () => {
                        await removeMember(home.id, uid)
                        setMessage(`${m.displayName} has been removed.`)
                      })
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <span className="text-sm text-slate-500">{ROLE_LABEL[m.role]}</span>
              )}
            </li>
          ))}
        </ul>

        {isAdmin && (
          <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            {invite ? (
              <div className="text-center">
                <p className="text-sm text-slate-500">Invite code, single use, valid 48 hours</p>
                <p className="my-2 font-mono text-3xl font-bold tracking-[0.3em]">{invite.code}</p>
                <button className="btn-primary w-full" onClick={shareInvite}>
                  Share invite
                </button>
              </div>
            ) : (
              <button
                className="btn-secondary w-full"
                disabled={busy}
                onClick={() => run(async () => setInvite(await createInvite(home.id, me.uid)))}
              >
                + Invite someone
              </button>
            )}
          </div>
        )}
      </section>

      {isAdmin && (
        <form className="card grid gap-3" onSubmit={onSave}>
          <h2 className="font-semibold">Settings</h2>
          <div>
            <label className="label" htmlFor="s-name">
              Name
            </label>
            <input id="s-name" className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="s-city">
                City
              </label>
              <input id="s-city" className="input" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="s-pin">
                Pincode
              </label>
              <input
                id="s-pin"
                className="input"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          </div>
          <button className="btn-primary" disabled={busy}>
            Save
          </button>
        </form>
      )}

      <section className="card grid gap-3">
        <h2 className="font-semibold">Your profile</h2>
        <div>
          <label className="label" htmlFor="s-display">Display name</label>
          <input
            id="s-display"
            className="input"
            maxLength={60}
            defaultValue={home.members[me.uid]?.displayName ?? ''}
            onBlur={(e) => {
              const val = e.target.value.trim()
              if (val && val !== home.members[me.uid]?.displayName) {
                run(async () => {
                  await updateDisplayName(home.id, me.uid, val)
                  setMessage('Display name updated.')
                })
              }
            }}
          />
        </div>
      </section>

      {isOwner && members.length > 1 && (
        <section className="card grid gap-3">
          <h2 className="font-semibold">Transfer ownership</h2>
          <p className="text-sm text-slate-500">Hand this Home to another member. You will become an admin.</p>
          <select
            className="input"
            defaultValue=""
            disabled={busy}
            onChange={(e) => {
              const targetUid = e.target.value
              if (!targetUid) return
              const target = home.members[targetUid]
              if (!confirm(`Transfer ownership of "${home.name}" to ${target.displayName}? You will become an admin.`)) {
                e.target.value = ''
                return
              }
              run(async () => {
                await transferOwnership(home.id, targetUid)
                setMessage(`Ownership transferred to ${target.displayName}.`)
              })
              e.target.value = ''
            }}
          >
            <option value="">Choose a member...</option>
            {members.filter(([uid]) => uid !== me.uid).map(([uid, m]) => (
              <option key={uid} value={uid}>{m.displayName}</option>
            ))}
          </select>
        </section>
      )}

      {message && <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>}

      <section className="grid gap-3">
        <Link to="/homes/new" className="btn-secondary">
          Create or join another Home
        </Link>
        {role !== 'owner' && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={() => {
              if (!confirm(`Leave "${home.name}"?`)) return
              run(async () => {
                await leaveHome(home.id, me.uid)
                navigate('/')
              })
            }}
          >
            Leave this Home
          </button>
        )}
        {isOwner && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={() => {
              if (!confirm(`Delete "${home.name}" and all its data? This cannot be undone.`)) return
              run(async () => {
                await deleteHome(home.id)
                navigate('/')
              })
            }}
          >
            Delete this Home
          </button>
        )}
        <button className="btn-secondary" onClick={() => signOutUser()}>
          Sign out
        </button>
      </section>
    </div>
  )
}
