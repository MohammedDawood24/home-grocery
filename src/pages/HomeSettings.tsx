import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { LOCALES, type Locale } from '../i18n'
import type { Role } from '../lib/types'
import { createInvite, deleteHome, leaveHome, removeMember, setMemberRole, transferOwnership, updateDisplayName, updateHomeSettings } from '../services/homes'

export function HomeSettings() {
  const { home, isAdmin, me, role } = useActiveHome()
  const isOwner = role === 'owner'
  const { signOutUser } = useAuth()
  const navigate = useNavigate()
  const { t, locale, setLocale } = useI18n()
  const [name, setName] = useState(home.name)
  const [city, setCity] = useState(home.city)
  const [pincode, setPincode] = useState(home.pincode)
  const [invite, setInvite] = useState<{ code: string; expiresAt: Date } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const ROLE_LABEL: Record<Role, string> = { owner: t('owner'), admin: t('admin'), member: t('member'), viewer: t('viewer') }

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
      setMessage(t('saved'))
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
      <h1 className="text-2xl font-bold">{t('home')}</h1>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t('members', { count: members.length })}</h2>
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
              <span className="min-w-0 flex-1 break-words">
                {m.displayName}
                {uid === me.uid && <span className="text-slate-500"> {t('you')}</span>}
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
                        setMessage(t('roleChanged', { name: m.displayName, role: ROLE_LABEL[e.target.value as Role] }))
                      })
                    }
                  >
                    <option value="admin">{t('admin')}</option>
                    <option value="member">{t('member')}</option>
                    <option value="viewer">{t('viewer')}</option>
                  </select>
                  <button
                    className="text-sm text-red-600 hover:text-red-800 dark:text-red-400"
                    disabled={busy}
                    onClick={() => {
                      if (!confirm(t('removeConfirm', { name: m.displayName, home: home.name }))) return
                      run(async () => {
                        await removeMember(home.id, uid)
                        setMessage(t('removedMessage', { name: m.displayName }))
                      })
                    }}
                  >
                    {t('remove')}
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
                <p className="text-sm text-slate-500">{t('inviteInfo')}</p>
                <p className="my-2 font-mono text-3xl font-bold tracking-[0.3em]">{invite.code}</p>
                <button className="btn-primary w-full" onClick={shareInvite}>
                  {t('shareInvite')}
                </button>
              </div>
            ) : (
              <button
                className="btn-secondary w-full"
                disabled={busy}
                onClick={() => run(async () => setInvite(await createInvite(home.id, me.uid)))}
              >
                {t('inviteSomeone')}
              </button>
            )}
          </div>
        )}
      </section>

      {isAdmin && (
        <form className="card grid gap-3" onSubmit={onSave}>
          <h2 className="font-semibold">{t('settings')}</h2>
          <div>
            <label className="label" htmlFor="s-name">
              {t('name')}
            </label>
            <input id="s-name" className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="s-city">
                {t('city')}
              </label>
              <input id="s-city" className="input" maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="s-pin">
                {t('pincode')}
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
            {t('save')}
          </button>
        </form>
      )}

      <section className="card grid gap-3">
        <h2 className="font-semibold">{t('yourProfile')}</h2>
        <div>
          <label className="label" htmlFor="s-display">{t('displayName')}</label>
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
                  setMessage(t('displayNameUpdated'))
                })
              }
            }}
          />
        </div>
      </section>

      <section className="card grid gap-3">
        <h2 className="font-semibold">{t('language')}</h2>
        <select
          className="input"
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
        >
          {(Object.entries(LOCALES) as [Locale, { label: string }][]).map(([code, { label }]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
      </section>

      {isOwner && members.length > 1 && (
        <section className="card grid gap-3">
          <h2 className="font-semibold">{t('transferOwnership')}</h2>
          <p className="text-sm text-slate-500">{t('transferDesc')}</p>
          <select
            className="input"
            defaultValue=""
            disabled={busy}
            onChange={(e) => {
              const targetUid = e.target.value
              if (!targetUid) return
              const target = home.members[targetUid]
              if (!confirm(t('transferConfirm', { home: home.name, name: target.displayName }))) {
                e.target.value = ''
                return
              }
              run(async () => {
                await transferOwnership(home.id, me.uid, targetUid)
                setMessage(t('transferredMessage', { name: target.displayName }))
              })
              e.target.value = ''
            }}
          >
            <option value="">{t('chooseMember')}</option>
            {members.filter(([uid]) => uid !== me.uid).map(([uid, m]) => (
              <option key={uid} value={uid}>{m.displayName}</option>
            ))}
          </select>
        </section>
      )}

      {message && <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>}

      <section className="grid gap-3">
        <Link to="/homes/new" className="btn-secondary">
          {t('createOrJoinAnother')}
        </Link>
        {role !== 'owner' && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={() => {
              if (!confirm(t('leaveConfirm', { name: home.name }))) return
              run(async () => {
                await leaveHome(home.id, me.uid)
                navigate('/')
              })
            }}
          >
            {t('leaveHome')}
          </button>
        )}
        {isOwner && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={() => {
              if (!confirm(t('deleteHomeConfirm', { name: home.name }))) return
              run(async () => {
                await deleteHome(home.id)
                navigate('/')
              })
            }}
          >
            {t('deleteHome')}
          </button>
        )}
        <button className="btn-secondary" onClick={() => signOutUser()}>
          {t('signOut')}
        </button>
      </section>
    </div>
  )
}
