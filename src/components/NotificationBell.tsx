import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useActiveHome } from '../context/HomeContext'
import { useI18n } from '../context/I18nContext'
import type { AppNotification } from '../lib/types-notification'
import { markAllRead, watchNotifications } from '../services/notifications'

export function NotificationBell() {
  const { home } = useActiveHome()
  const { user } = useAuth()
  const { t } = useI18n()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return watchNotifications(home.id, setNotifications, () => {})
  }, [home.id])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const uid = user?.uid ?? ''
  const unread = notifications.filter((n) => !n.readBy.includes(uid))

  const handleOpen = () => {
    setOpen(!open)
    if (!open && unread.length > 0) {
      markAllRead(home.id, notifications, uid)
    }
  }

  const timeAgo = (n: AppNotification) => {
    if (!n.createdAt) return ''
    const diff = Date.now() - n.createdAt.toMillis()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return t('justNow')
    if (mins < 60) return t('minutesAgo', { count: String(mins) })
    const hours = Math.floor(mins / 60)
    if (hours < 24) return t('hoursAgo', { count: String(hours) })
    return t('daysAgo', { count: String(Math.floor(hours / 24)) })
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={handleOpen}
        className="relative rounded-full p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label={t('notifications')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-3 py-2 font-semibold dark:border-slate-800">
            {t('notifications')}
          </div>
          {notifications.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-400">{t('noNotifications')}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`border-b border-slate-50 px-3 py-2 text-sm last:border-0 dark:border-slate-800 ${
                    !n.readBy.includes(uid) ? 'bg-brand-50/50 dark:bg-brand-900/20' : ''
                  }`}
                >
                  <p>{n.message}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{timeAgo(n)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
