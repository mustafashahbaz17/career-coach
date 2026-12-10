// The list of pages (routes). Each URL path shows one page component.
// Pages wrapped in <RequireAuth> are private: signed-out visitors are sent to /signin.
import { useState, useEffect, lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Splash, { shouldShowSplash } from './components/Splash'
import PublicLayout from './components/PublicLayout'
import RequireAuth from './auth/RequireAuth'
import Landing from './pages/Landing'
import NotFound from './pages/NotFound'
import LookCheck from './pages/app/LookCheck'
import Privacy from './pages/Privacy'
import Walkthrough from './pages/Walkthrough'
import Pricing from './pages/Pricing'
import SignIn from './pages/auth/SignIn'
import SignUp from './pages/auth/SignUp'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'
import SystemCheck from './pages/app/SystemCheck'
import Onboarding from './pages/onboarding/Onboarding'
import Dashboard from './pages/app/Dashboard'
import History from './pages/app/History'
import Vent from './pages/app/Vent'
import Matches from './pages/app/Matches'
import Tracker from './pages/app/Tracker'
import Admin from './pages/app/Admin'
import Account from './pages/app/Account'
import Settings from './pages/app/Settings'
import CvStudio from './pages/app/CvStudio'
import Interview from './pages/app/Interview'
import Negotiate from './pages/app/Negotiate'
import Coach from './pages/app/Coach'
import Upgrade from './pages/app/Upgrade'
// Design preview: an Apple.com-style copy of the home page, kept in its own files (src/pages/apple)
const AppleLanding = lazy(() => import('./pages/apple/AppleLanding'))

export default function App() {
  // Welcome splash with Coach Capy: decided once, when the site first loads (first visit this browser session).
  const { pathname } = useLocation()
  const [splash, setSplash] = useState(() => shouldShowSplash(pathname))
  // While the tab is in the background, the title invites you back; it returns to normal when you do.
  useEffect(() => {
    let title = document.title
    const on = () => {
      if (document.hidden) { title = document.title; document.title = 'Come back soon! – Coach Capy' } else document.title = title
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  return (
    <>
    {splash && <Splash onDone={() => setSplash(false)} />}
    {/* while the splash is open, the site behind it can't be focused or read out */}
    <div inert={splash}>
    <Routes>
      {/* Account pages: full-screen two-column design, no top bar */}
      <Route path="/signin" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/apple" element={<Suspense fallback={null}><AppleLanding /></Suspense>} />

      <Route element={<PublicLayout />}>
        {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/walkthrough" element={<Walkthrough />} />

        {/* Private (sign-in required) */}
        <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/history" element={<RequireAuth><History /></RequireAuth>} />
        <Route path="/vent" element={<RequireAuth><Vent /></RequireAuth>} />
        <Route path="/matches" element={<RequireAuth><Matches /></RequireAuth>} />
        <Route path="/tracker" element={<RequireAuth><Tracker /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
        <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="/cv" element={<RequireAuth><CvStudio /></RequireAuth>} />
        <Route path="/interview" element={<RequireAuth><Interview /></RequireAuth>} />
        <Route path="/negotiate" element={<RequireAuth><Negotiate /></RequireAuth>} />
        <Route path="/coach" element={<RequireAuth><Coach /></RequireAuth>} />
        <Route path="/look-check" element={<RequireAuth><LookCheck /></RequireAuth>} />
        <Route path="/pricing/upgrade" element={<RequireAuth><Upgrade /></RequireAuth>} />
        <Route path="/system-check" element={<RequireAuth><SystemCheck /></RequireAuth>} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </div>
    </>
  )
}
