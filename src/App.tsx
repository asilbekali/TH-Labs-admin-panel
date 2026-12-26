import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
// The React entry point, not /next — this is a Vite SPA. Mounted here rather
// than inside Layout so the login screen is measured too; it only injects its
// script in a production build and no-ops elsewhere.
import { Analytics } from '@vercel/analytics/react'
import { beforeSend } from './lib/analytics'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { ToastProvider } from './components/Toast'
import { Layout } from './components/Layout'
import { Activity } from './pages/Activity'
import { Admins } from './pages/Admins'
import { Billing } from './pages/Billing'
import { Dashboard } from './pages/Dashboard'
import { GuestDashboard } from './pages/GuestDashboard'
import { Login } from './pages/Login'
import { UserDetail } from './pages/UserDetail'
import { Users } from './pages/Users'
import { Community } from './pages/Community'
import { Guests } from './pages/Guests'
import { Feedback } from './pages/Feedback'
import { FeedbackInboxProvider } from './lib/feedbackInbox'
import { PermissionProvider } from './auth/permissions'
import { Mail } from './pages/Mail'
import { Games } from './pages/Games'
import { Companies } from './pages/Companies'
import { CompanyDetail } from './pages/CompanyDetail'
import { PromoCodes } from './pages/PromoCodes'

// The office TV pulls in framer-motion and its own fonts; the rest of the
// panel should not pay for that, so it loads only when /city is opened.
const MissionControl = lazy(() =>
  import('./mission/MissionControl').then((m) => ({ default: m.MissionControl })),
)

/**
 * Blocks the app until the boot-time refresh has settled, so a signed-in user
 * reloading a deep link isn't bounced to /login for a frame.
 */
function RequireAuth({ bare = false }: { bare?: boolean }) {
  const { user, ready, isGuest } = useAuth()
  const location = useLocation()

  if (!ready) {
    return (
      <div className="center-screen">
        <span className="spinner" style={{ width: 22, height: 22, color: 'var(--accent)' }} />
        <span style={{ color: 'var(--text-faint)', fontSize: 13 }}>Restoring session…</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  // A guest has two pages. The API refuses them the rest as well.
  if (isGuest && location.pathname !== '/' && location.pathname !== '/city') return <Navigate to="/" replace />

  // Inside the auth gate so the untriaged poll only ever runs for a signed-in
  // staff session — mounted above Layout, which renders the nav badge.
  return (
    <FeedbackInboxProvider off={isGuest}>
      <PermissionProvider>
        {/* `bare` drops the sidebar and top bar — for the office TV. */}
        {bare ? <Outlet /> : <Layout />}
      </PermissionProvider>
    </FeedbackInboxProvider>
  )
}

function Home() {
  return useAuth().isGuest ? <GuestDashboard /> : <Dashboard />
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<RequireAuth />}>
              <Route index element={<Home />} />
              <Route path="users" element={<Users />} />
              <Route path="users/:id" element={<UserDetail />} />
              <Route path="admins" element={<Admins />} />
              <Route path="community" element={<Community />} />
              <Route path="guests" element={<Guests />} />
              <Route path="feedback" element={<Feedback />} />
              <Route path="billing" element={<Billing />} />
              <Route path="companies" element={<Companies />} />
              <Route path="companies/:id" element={<CompanyDetail />} />
              <Route path="promo-codes" element={<PromoCodes />} />
              <Route path="activity" element={<Activity />} />
              <Route path="mail" element={<Mail />} />
              <Route path="games" element={<Games />} />
            </Route>
            <Route element={<RequireAuth bare />}>
              <Route
                path="city"
                element={
                  <Suspense fallback={<div className="center-screen" />}>
                    <MissionControl />
                  </Suspense>
                }
              />
            </Route>
            <Route path="/wait-list" element={<Navigate to="/community" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Analytics beforeSend={beforeSend} />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
