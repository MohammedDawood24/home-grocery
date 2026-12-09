import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import { NotificationBell } from './NotificationBell'
import { useOnline } from './useOnline'

export function Layout() {
  const { homes, home, switchHome } = useHome()
  const online = useOnline()
  const navigate = useNavigate()
  const { t } = useI18n()

  const tabs = [
    { to: '/', label: t('lists'), icon: '📝', end: true },
    { to: '/bills', label: t('bills'), icon: '🧾', end: false },
    { to: '/history', label: t('history'), icon: '📋', end: false },
    { to: '/prices', label: t('prices'), icon: '₹', end: false },
    { to: '/home', label: t('home'), icon: '🏠', end: false },
  ]

  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col">
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="flex h-14 items-center gap-2 px-4">
          <label className="sr-only" htmlFor="home-switcher">
            {t('home')}
          </label>
          <select
            id="home-switcher"
            className="min-w-0 flex-1 truncate bg-transparent text-lg font-semibold outline-none"
            value={home?.id ?? ''}
            onChange={(e) => {
              if (e.target.value === '__new') navigate('/homes/new')
              else {
                switchHome(e.target.value)
                navigate('/')
              }
            }}
          >
            {homes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
            <option value="__new">{t('createOrJoinHome')}</option>
          </select>
          <NotificationBell />
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
              online
                ? 'bg-brand-50 text-brand-700 dark:bg-brand-800/30 dark:text-brand-100'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
            }`}
            title={online ? t('synced') : t('offlineTooltip')}
          >
            {online ? `☁︎ ${t('synced')}` : `⚠︎ ${t('offline')}`}
          </span>
        </div>
      </header>

      <main className="flex-1 px-4 pt-4 pb-28">
        <Outlet />
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center text-xs font-medium ${
                  isActive ? 'text-brand-700 dark:text-brand-100' : 'text-slate-500'
                }`
              }
            >
              <span className="text-xl leading-none" aria-hidden>
                {tab.icon}
              </span>
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
