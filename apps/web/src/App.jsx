import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { getUser, getPreferredMode, initAuth, initNativeAuthBridge } from './data/authStore.js'
import { homePathFor, goingOutPath, VENUE_HOME, NEW_VENUE_PATH, venuePath } from './data/appMode.js'
import { loadSavedFromDB, loadSavedVenuesFromDB } from './data/savedStore.js'
import { loadHiddenVenues } from './data/hiddenVenuesStore.js'
import { loadAllSpecials } from './data/specials.js'
import { loadGoingCounts } from './data/goingStore.js'
import { EventsProvider } from './data/EventsContext.jsx'
import { track } from './lib/analytics.js'
import ThemeChooser from './components/ThemeChooser.jsx'
import AppBanner from './components/AppBanner.jsx'
import SignInPage from './pages/SignInPage.jsx'
import DiscoverPage from './pages/DiscoverPage.jsx'
import BrowsePage from './pages/BrowsePage.jsx'
import SavedPage from './pages/SavedPage.jsx'
import VenueListPage from './pages/VenueListPage.jsx'
import VenueRegisterPage from './pages/VenueRegisterPage.jsx'
import VenueEventsPage from './pages/VenueEventsPage.jsx'
import VenueProfilePage from './pages/VenueProfilePage.jsx'
import VenueManagePage from './pages/VenueManagePage.jsx'
import EventDetailPage from './pages/EventDetailPage.jsx'
import AccountSettingsPage from './pages/AccountSettingsPage.jsx'
import PrivacyPage from './pages/PrivacyPage.jsx'
import TermsPage from './pages/TermsPage.jsx'
import DeleteAccountPage from './pages/DeleteAccountPage.jsx'
import ResetPasswordPage from './pages/ResetPasswordPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import FeedbackPage from './pages/FeedbackPage.jsx'
import { isNative } from './lib/platform.js'
import BottomNav from './components/BottomNav.jsx'

const CUSTOMER_HOME = goingOutPath('events', 'discover')

// /manage/<uuid> moved to /manage/venues/<uuid>; carry the id across.
function LegacyVenueRedirect() {
  const { id } = useParams()
  return <Navigate to={venuePath(id)} replace />
}

// After signing in, return to wherever the user was when they hit the gate
function SignInRoute({ user }) {
  const location = useLocation()
  // Back to wherever they were sent from, otherwise the mode they last chose.
  // This is the only thing the stored preference is used for.
  if (user) return <Navigate to={location.state?.from || homePathFor(getPreferredMode())} replace />
  return <SignInPage />
}

export default function App() {
  const [user, setUser] = useState(() => getUser())
  const [ready, setReady] = useState(false)
  const location = useLocation()

  useEffect(() => {
    return initAuth(u => {
      setUser(u)
      setReady(true)
      loadGoingCounts()          // public counts — no account needed
      if (u) { loadSavedFromDB(); loadSavedVenuesFromDB() }   // personal saves need one
      loadHiddenVenues()         // signed out, this empties the list
      loadAllSpecials()          // venues' food & drink specials (demo account sees demo ones)
    })
  }, [])

  useEffect(() => { track('app_opened') }, [])

  // Native only: catches the deep link Google sends us back on after OAuth.
  useEffect(() => {
    let cleanup
    initNativeAuthBridge(err => {
      console.error('Native sign-in failed:', err)
    }).then(fn => { cleanup = fn })
    return () => cleanup?.()
  }, [])

  if (!ready) return <div className="app-loading" />

  // Remembers where they were going, so signing in returns them there (with
  // its query, e.g. ?activate=1 from a setup email) instead of the home page.
  const authed = el => (user
    ? el
    : <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />)

  return (
    <EventsProvider>
      <AppBanner />
      <Routes>
        <Route path="/" element={<Navigate to={CUSTOMER_HOME} replace />} />
        <Route path="/signin" element={<SignInRoute user={user} />} />

        {/* Public — browse without an account.
            /going-out/<events|venues>/<page>: both halves of what you are
            looking at live in the path, so the toggle is the same one on all
            three pages and a shared link opens the view it was shared from. */}
        <Route path="/going-out/:view/discover" element={<DiscoverPage />} />
        <Route path="/going-out/:view/browse" element={<BrowsePage />} />
        <Route path="/going-out/:view/saved" element={<SavedPage />} />
        {/* The flat paths these replaced. Kept because they are in the wild —
            shared links, home-screen shortcuts, anyone's history. */}
        <Route path="/discover" element={<Navigate to={CUSTOMER_HOME} replace />} />
        <Route path="/browse" element={<Navigate to={goingOutPath('events', 'browse')} replace />} />
        <Route path="/saved" element={<Navigate to={goingOutPath('events', 'saved')} replace />} />
        <Route path="/event/:id" element={<EventDetailPage />} />
        <Route path="/venue/:id" element={<VenueProfilePage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        {/* Public on purpose — this is the deletion URL given to Google Play,
            and someone locked out of their account still has to reach it. */}
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        {/* Public: reached from the reset email, before the person is signed in.
            The page signs them in with the email's token, then asks for the
            new password. */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Account required */}
        <Route path="/settings" element={authed(<AccountSettingsPage />)} />
        <Route path="/feedback" element={authed(<FeedbackPage />)} />
        {/* WhatsOn? staff: website only. Keeping staff tools out of the apps
            avoids Apple's "hidden features" rule; the database refuses staff
            actions from anyone not on the staff list anyway. */}
        {!isNative() && <Route path="/admin" element={authed(<AdminPage />)} />}
        {/* Venue management lives under /manage so it never overlaps the
            public /venue/:id page above. useAppMode() reads this prefix to
            decide which of the two apps the user is in. */}
        <Route path="/manage/venues" element={authed(<VenueListPage />)} />
        <Route path="/manage/venues/new" element={authed(<VenueRegisterPage />)} />
        <Route path="/manage/venues/:id" element={authed(<VenueManagePage />)} />
        <Route path="/manage/events/upcoming" element={authed(<VenueEventsPage period="upcoming" />)} />
        <Route path="/manage/events/past" element={authed(<VenueEventsPage period="past" />)} />
        {/* Where venue pages used to live. Owners have these bookmarked. */}
        <Route path="/manage" element={<Navigate to={VENUE_HOME} replace />} />
        <Route path="/manage/new" element={<Navigate to={NEW_VENUE_PATH} replace />} />
        <Route path="/manage/:id" element={<LegacyVenueRedirect />} />
        {/* The public pages again, inside venue mode. An owner checking how a
            listing looks should not be dropped into the customer app to do
            it — same components, same data, just reached from this side. */}
        <Route path="/manage/preview/event/:id" element={authed(<EventDetailPage />)} />
        <Route path="/manage/preview/venue/:id" element={authed(<VenueProfilePage />)} />

        <Route path="*" element={<Navigate to={CUSTOMER_HOME} replace />} />
      </Routes>
      {!['/signin', '/reset-password'].includes(location.pathname) && <BottomNav />}
      <ThemeChooser />
    </EventsProvider>
  )
}
