import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { HomeProvider, useHome } from './context/HomeContext'
import { useOnline } from './components/useOnline'
import { HomeSettings } from './pages/HomeSettings'
import { ListDetail } from './pages/ListDetail'
import { ListsPage } from './pages/ListsPage'
import { Onboarding } from './pages/Onboarding'
import { PricesPage } from './pages/PricesPage'
import { BillUpload } from './pages/BillUpload'
import { SignIn } from './pages/SignIn'

function Splash({ text = 'Loading…' }: { text?: string }) {
  return <div className="flex min-h-full items-center justify-center text-slate-500">{text}</div>
}

function ErrorScreen({ message }: { message: string }) {
  const { signOutUser } = useAuth()
  const online = useOnline()
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-lg font-semibold text-red-600 dark:text-red-400">Something went wrong</p>
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
      {!online && <p className="text-sm text-amber-600">You appear to be offline.</p>}
      <div className="flex gap-3">
        <button className="btn-primary" onClick={() => location.reload()}>
          Retry
        </button>
        <button className="btn-secondary" onClick={() => signOutUser()}>
          Sign out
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

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
