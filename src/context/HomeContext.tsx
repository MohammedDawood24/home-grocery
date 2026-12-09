import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Home, Person, Role } from '../lib/types'
import { displayNameOf, watchMyHomes } from '../services/homes'
import { useUser } from './AuthContext'

interface HomeState {
  homes: Home[]
  loading: boolean
  error: string | null
  home: Home | null
  role: Role | null
  canEdit: boolean
  isAdmin: boolean
  me: Person
  switchHome: (homeId: string) => void
}

const HomeContext = createContext<HomeState | null>(null)
const STORAGE_KEY = 'gharlist.activeHomeId'

export function HomeProvider({ children }: { children: ReactNode }) {
  const user = useUser()
  const [homes, setHomes] = useState<Home[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY))

  useEffect(
    () =>
      watchMyHomes(
        user.uid,
        (h) => {
          setHomes(h)
          setLoading(false)
          setError(null)
        },
        (e) => {
          setError(e.message)
          setLoading(false)
        },
      ),
    [user.uid],
  )

  const switchHome = useCallback((homeId: string) => {
    localStorage.setItem(STORAGE_KEY, homeId)
    setActiveId(homeId)
  }, [])

  const value = useMemo<HomeState>(() => {
    const home = homes.find((h) => h.id === activeId) ?? homes[0] ?? null
    const role = home?.members[user.uid]?.role ?? null
    return {
      homes,
      loading,
      error,
      home,
      role,
      canEdit: role !== null && role !== 'viewer',
      isAdmin: role === 'owner' || role === 'admin',
      me: { uid: user.uid, name: displayNameOf(user) },
      switchHome,
    }
  }, [homes, activeId, loading, error, user, switchHome])

  return <HomeContext.Provider value={value}>{children}</HomeContext.Provider>
}

export function useHome() {
  const ctx = useContext(HomeContext)
  if (!ctx) throw new Error('useHome must be used inside HomeProvider')
  return ctx
}

/** For pages rendered only once a Home is selected. */
export function useActiveHome() {
  const ctx = useHome()
  if (!ctx.home) throw new Error('useActiveHome called with no Home')
  return { ...ctx, home: ctx.home }
}
