import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { HomeProvider, useHome } from './context/HomeContext'
import { HomeSettings } from './pages/HomeSettings'
import { ListDetail } from './pages/ListDetail'
import { ListsPage } from './pages/ListsPage'
import { Onboarding } from './pages/Onboarding'
import { PricesPage } from './pages/PricesPage'
import { SignIn } from './pages/SignIn'

function Splash({ text = 'Loading…' }: { text?: string }) {
  return <div className="flex min-h-full items-center justify-center text-slate-500">{text}</div>
}

function SignedInApp() {
  const { loading, home, error } = useHome()
  if (loading) return <Splash />
  if (error) return <Splash text={error} />

  return (
    <Routes>
      <Route path="/homes/new" element={<Onboarding />} />
      <Route path="/join" element={<Onboarding />} />
      {home ? (
        <Route element={<Layout />}>
          <Route index element={<ListsPage />} />
          <Route path="/lists/:listId" element={<ListDetail />} />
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
