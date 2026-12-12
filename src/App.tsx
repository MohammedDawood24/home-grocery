import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { HomeProvider, useHome } from './context/HomeContext'
import { I18nProvider, useI18n } from './context/I18nContext'
import { useOnline } from './components/useOnline'
import { HomeSettings } from './pages/HomeSettings'
import { ListDetail } from './pages/ListDetail'
import { ListsPage } from './pages/ListsPage'
import { Onboarding } from './pages/Onboarding'
import { PricesPage } from './pages/PricesPage'
import { PurchaseHistory } from './pages/PurchaseHistory'
import { BillUpload } from './pages/BillUpload'
import { SignIn } from './pages/SignIn'

// The admin area is a separate bundle with its own email/password session, so
// household users never download it and the two sign-ins never mix.
const AdminApp = lazy(() => import('./admin/AdminApp'))

function Splash() {
  const { t } = useI18n()
  return <div className="flex min-h-full items-center justify-center text-slate-500">{t('loading')}</div>
}

function ErrorScreen({ message }: { message: string }) {
  const { signOutUser } = useAuth()
  const { t } = useI18n()
  const online = useOnline()
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-lg font-semibold text-red-600 dark:text-red-400">{t('somethingWentWrong')}</p>
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
      {!online && <p className="text-sm text-amber-600">{t('youAppearOffline')}</p>}
      <div className="flex gap-3">
        <button className="btn-primary" onClick={() => location.reload()}>
          {t('retry')}
        </button>
        <button className="btn-secondary" onClick={() => signOutUser()}>
          {t('signOut')}
        </button>
      </div>
    </div>
  )
}

function SignedInApp() {
  const { loading, home, error } = useHome()
  if (loading) return <Splash />
  if (error) return <ErrorScreen message={error} />

  return (
    <Routes>
      <Route path="/homes/new" element={<Onboarding />} />
      <Route path="/join" element={<Onboarding />} />
      {home ? (
        <Route element={<Layout />}>
          <Route index element={<ListsPage />} />
          <Route path="/lists/:listId" element={<ListDetail />} />
          <Route path="/bills" element={<BillUpload />} />
          <Route path="/history" element={<PurchaseHistory />} />
          <Route path="/prices" element={<PricesPage />} />
          <Route path="/home" element={<HomeSettings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      ) : (
        <Route path="*" element={<Onboarding />} />
      )}
    </Routes>
  )
}

function Gate() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <SignIn />
  return (
    // Keyed by uid so switching accounts resets all Home state.
    <HomeProvider key={user.uid}>
      <SignedInApp />
    </HomeProvider>
  )
}

function Root() {
  const { pathname } = useLocation()
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense fallback={<div className="flex min-h-full items-center justify-center text-slate-500">Loading…</div>}>
        <AdminApp />
      </Suspense>
    )
  }
  return (
    <I18nProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </I18nProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  )
}
