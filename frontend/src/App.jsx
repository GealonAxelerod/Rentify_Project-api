import { useState, useEffect, useRef, useCallback, Suspense, lazy } from 'react'
import PropTypes from 'prop-types'
import { Routes, Route, Navigate, Link, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { Bell, User, ShoppingCart, MessageCircle, X, Trash2, ArrowRight, Moon, Sun, ChevronDown, LogOut } from 'lucide-react'
import { useApp } from './contexts/AppContext'
import BottomNav from './components/BottomNav'
import RentifyLogo from './components/RentifyLogo'
import ErrorBoundary from './components/ErrorBoundary'
import SessionTimeoutBanner from './components/SessionTimeoutBanner'
import LoadingScreen from './components/LoadingScreen'
import Landing from './pages/customerpages/Landing'
import RentalAssistant from './components/RentalAssistant'

// Admin
const AdminLogin = lazy(() => import('./pages/adminpages/AdminLogin'))
const AdminLayout = lazy(() => import('./components/AdminLayout'))
const AdminOverview = lazy(() => import('./pages/adminpages/AdminOverview'))
const AdminStaffApplications = lazy(() => import('./pages/adminpages/AdminStaffApplications'))
const AdminStaff = lazy(() => import('./pages/adminpages/AdminStaff'))
const AdminEarnings = lazy(() => import('./pages/adminpages/AdminEarnings'))
const AdminAnalytics = lazy(() => import('./pages/adminpages/AdminAnalytics'))
const AdminReviews = lazy(() => import('./pages/adminpages/AdminReviews'))
const AdminNotifications = lazy(() => import('./pages/adminpages/AdminNotifications'))
const AdminProfile = lazy(() => import('./pages/adminpages/AdminProfile'))
const Customers = lazy(() => import('./pages/adminpages/Customers'))
const Reports = lazy(() => import('./pages/customerpages/Reports'))
const Complaints = lazy(() => import('./pages/customerpages/Complaints'))
const Settings = lazy(() => import('./pages/customerpages/Settings'))

// Staff
const StaffLayout = lazy(() => import('./components/StaffLayout'))
const StaffOverview = lazy(() => import('./pages/staffpages/StaffOverview'))
const StaffMessages = lazy(() => import('./pages/staffpages/StaffMessages'))
const StaffProfile = lazy(() => import('./pages/staffpages/StaffProfile'))
const StaffAssistedBooking = lazy(() => import('./pages/staffpages/StaffAssistedBooking'))
const ActiveTracking = lazy(() => import('./pages/staffpages/ActiveTracking'))
const CategoriesSearch = lazy(() => import('./pages/staffpages/CategoriesSearch'))
const StaffRentalRequests = lazy(() => import('./pages/staffpages/StaffRentalRequests'))
const StaffBookings = lazy(() => import('./pages/staffpages/StaffBookings'))
const StaffListings = lazy(() => import('./pages/staffpages/StaffListings'))

// Customer
const Home = lazy(() => import('./pages/customerpages/Home'))
const Search = lazy(() => import('./pages/customerpages/Search'))
const ItemDetails = lazy(() => import('./pages/customerpages/ItemDetails'))
const Reserve = lazy(() => import('./pages/customerpages/Reserve'))
const Checkout = lazy(() => import('./pages/customerpages/Checkout'))
const BookingConfirmation = lazy(() => import('./pages/customerpages/BookingConfirmation'))
const MyRentals = lazy(() => import('./pages/customerpages/MyRentals'))
const Messages = lazy(() => import('./pages/customerpages/Messages'))
const Notifications = lazy(() => import('./pages/customerpages/Notifications'))
const Profile = lazy(() => import('./pages/customerpages/Profile'))
const Favorites = lazy(() => import('./pages/customerpages/Favorites'))
const AccountSettings = lazy(() => import('./pages/customerpages/AccountSettings'))
const PrivacySettings = lazy(() => import('./pages/customerpages/PrivacySettings'))
const DataPermissions = lazy(() => import('./pages/customerpages/DataPermissions'))
const ActivityStatus = lazy(() => import('./pages/customerpages/ActivityStatus'))
const NotificationPrefs = lazy(() => import('./pages/customerpages/NotificationPrefs'))
const PersonalInfo = lazy(() => import('./pages/customerpages/PersonalInfo'))
const HelpSupport = lazy(() => import('./pages/customerpages/HelpSupport'))
const ExtendRental = lazy(() => import('./pages/customerpages/ExtendRental'))
const ExtendRentalPending = lazy(() => import('./pages/customerpages/ExtendRentalPending'))
const ReturnReview = lazy(() => import('./pages/customerpages/ReturnReview'))
const ChangePassword = lazy(() => import('./pages/customerpages/ChangePassword'))
const TwoFactorAuth = lazy(() => import('./pages/customerpages/TwoFactorAuth'))
const LoginActivity = lazy(() => import('./pages/customerpages/LoginActivity'))
const ConnectedApps = lazy(() => import('./pages/customerpages/ConnectedApps'))
const DeleteAccount = lazy(() => import('./pages/customerpages/DeleteAccount'))
const DeleteAccountSuccess = lazy(() => import('./pages/customerpages/DeleteAccountSuccess'))
const DownloadData = lazy(() => import('./pages/customerpages/DownloadData'))
const SubmitRequest = lazy(() => import('./pages/customerpages/SubmitRequest'))
const LegalPage = lazy(() => import('./pages/customerpages/LegalPage'))
const AuthPage = lazy(() => import('./pages/customerpages/AuthPage'))
const OwnerAuthPage = lazy(() => import('./pages/customerpages/OwnerAuthPage'))
const ForgotPassword = lazy(() => import('./pages/customerpages/ForgotPassword'))
const VerifyResetCode = lazy(() => import('./pages/customerpages/VerifyResetCode'))
const ResetPassword = lazy(() => import('./pages/customerpages/ResetPassword'))

const PUBLIC_ROUTES = ['/', '/login', '/register', '/owner/login', '/forgot-password', '/verify-reset-code', '/reset-password', '/landing']

function GetLayout({ children }) {
  const { isLoggedIn, cart, removeFromCart, logout, unreadMessageCount, theme, toggleTheme } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [cartOpen, setCartOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false)
  const [messagesOpen, setMessagesOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const profileMenuButtonRef = useRef(null)
  const logoutModalRef = useRef(null)
  const logoutCancelRef = useRef(null)
  const cartCount = cart.length
  const cartSubtotal = cart.reduce((sum, c) => sum + (c.price || 0), 0)

  useEffect(() => {
    if (!profileMenuOpen) return undefined

    const handlePointerDown = event => {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false)
    }
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
        profileMenuRef.current?.querySelector('button')?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [profileMenuOpen])

  const closeLogoutConfirmation = useCallback(() => {
    setLogoutConfirmationOpen(false)
    requestAnimationFrame(() => profileMenuButtonRef.current?.focus())
  }, [])

  useEffect(() => {
    if (!logoutConfirmationOpen) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    logoutCancelRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeLogoutConfirmation()
        return
      }

      if (event.key === 'Tab') {
        const focusableElements = logoutModalRef.current?.querySelectorAll('button:not(:disabled)')
        if (!focusableElements?.length) return

        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]
        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [logoutConfirmationOpen, closeLogoutConfirmation])

  const goCheckout = () => { setCartOpen(false); navigate('/search') }
  const goReserve = () => { setCartOpen(false); navigate('/checkout') }
  const viewCartItem = (id) => { setCartOpen(false); navigate(`/item/${id}`) }
  const isMessagesOpen = messagesOpen || pathname === '/messages'
  const toggleMessages = () => {
    if (pathname === '/messages') {
      setMessagesOpen(false)
      navigate('/home', { replace: true })
      return
    }
    setMessagesOpen(open => !open)
  }
  const closeMessages = () => {
    setMessagesOpen(false)
    if (pathname === '/messages') navigate('/home', { replace: true })
  }
  const confirmLogout = () => {
    setLogoutConfirmationOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-frame">
      <header className="app-topbar">
        <Link className="app-topbar-brand" to="/">
          <span className="app-topbar-brand-mark"><RentifyLogo size={31} /></span>
          <span>Rentify</span>
        </Link>
        <nav className="app-topbar-links" aria-label="Main navigation">
          <NavLink to="/home" className={({ isActive }) => isActive ? 'active' : undefined}>Explore</NavLink>
          <NavLink to="/search" className={({ isActive }) => isActive ? 'active' : undefined}>Browse rentals</NavLink>
          {isLoggedIn && <NavLink to="/my-rentals" className={({ isActive }) => isActive ? 'active' : undefined}>My rentals</NavLink>}
        </nav>
        <div className="app-topbar-user">
          {isLoggedIn ? (
            <>
              <button className="app-topbar-icon app-topbar-cart" onClick={() => setCartOpen(true)} aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}>
                <ShoppingCart size={18} />
                {cartCount > 0 && <span className="app-topbar-cart-badge">{cartCount}</span>}
              </button>
              <button
                type="button"
                className="app-topbar-icon app-topbar-message"
                aria-label={`Messages${unreadMessageCount > 0 ? `, ${unreadMessageCount} unread` : ''}`}
                aria-controls="messages-floating-panel"
                aria-expanded={isMessagesOpen}
                onClick={toggleMessages}
              >
                <MessageCircle size={18} />
                {unreadMessageCount > 0 && (
                  <span className="app-topbar-cart-badge" aria-hidden="true">
                    {unreadMessageCount > 99 ? '99+' : unreadMessageCount}
                  </span>
                )}
              </button>
              <Link className="app-topbar-icon" to="/notifications" aria-label="Notifications">
                <Bell size={18} />
              </Link>
              <div className="app-topbar-profile-wrap" ref={profileMenuRef}>
                <button
                  type="button"
                  ref={profileMenuButtonRef}
                  className="app-topbar-user-profile"
                  aria-label="Profile menu"
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  onClick={() => setProfileMenuOpen(open => !open)}
                >
                  <User size={18} aria-hidden="true" />
                  <ChevronDown size={13} className="app-topbar-profile-chevron" aria-hidden="true" />
                </button>
                {profileMenuOpen && (
                  <div className="app-topbar-profile-menu" role="menu" aria-label="Profile options">
                    <Link to="/profile" role="menuitem" onClick={() => setProfileMenuOpen(false)}>Profile</Link>
                    <Link to="/account-settings" role="menuitem" onClick={() => setProfileMenuOpen(false)}>Account settings</Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setLogoutConfirmationOpen(true)
                      }}
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
              <button className="app-topbar-icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </>
          ) : (
            <>
              <button className="app-topbar-icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button className="app-topbar-login" onClick={() => navigate('/login')}>Log in</button>
              <button className="app-topbar-join" onClick={() => navigate('/register')}>
                Join <ArrowRight size={15} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </header>

      {logoutConfirmationOpen && (
        <div
          className="logout-confirmation-overlay"
          role="presentation"
          onClick={closeLogoutConfirmation}
        >
          <section
            ref={logoutModalRef}
            className="logout-confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirmation-title"
            aria-describedby="logout-confirmation-description"
            onClick={event => event.stopPropagation()}
          >
            <button
              className="logout-confirmation-close"
              type="button"
              aria-label="Close logout confirmation"
              onClick={closeLogoutConfirmation}
            >
              <X size={18} aria-hidden="true" />
            </button>
            <span className="logout-confirmation-icon" aria-hidden="true">
              <LogOut size={23} />
            </span>
            <h2 id="logout-confirmation-title">Are you sure you want to log out?</h2>
            <p id="logout-confirmation-description">
              You will need to log in again to access your account.
            </p>
            <div className="logout-confirmation-actions">
              <button
                ref={logoutCancelRef}
                className="logout-confirmation-cancel"
                type="button"
                onClick={closeLogoutConfirmation}
              >
                Cancel
              </button>
              <button className="logout-confirmation-confirm" type="button" onClick={confirmLogout}>
                Yes, Log Out
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Cart drawer */}
      <div className={`cart-drawer-overlay${cartOpen ? ' open' : ''}`} aria-hidden={!cartOpen}>
        <aside className={`cart-drawer${cartOpen ? ' open' : ''}`} role="dialog" aria-label="Your cart">
          <div className="cart-drawer-header">
            <span className="cart-drawer-title">Your cart</span>
            <button className="cart-drawer-close" onClick={() => setCartOpen(false)} aria-label="Close cart">
              <X size={18} />
            </button>
          </div>
          {cart.length === 0 ? (
            <div className="cart-drawer-empty">
              <ShoppingCart size={30} />
              <p>No items in your cart yet.</p>
              <button className="cart-drawer-empty-link" onClick={goCheckout}>Browse items</button>
            </div>
          ) : (
            <>
              <div className="cart-drawer-list">
                {cart.map(c => (
                  <div key={c.id} className="cart-drawer-item" onClick={() => viewCartItem(c.id)} style={{ cursor: 'pointer' }}>
                    <img src={c.image} alt="" className="cart-drawer-item-img" />
                    <div className="cart-drawer-item-body">
                      <span className="cart-drawer-item-name">{c.title}</span>
                      <span className="cart-drawer-item-price">₱{c.price}<span> /day</span></span>
                    </div>
                    <button className="cart-drawer-item-remove" onClick={(e) => { e.stopPropagation(); removeFromCart(c.id) }} aria-label={`Remove ${c.title} from cart`}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="cart-drawer-footer">
                <div className="cart-drawer-subtotal">
                  <span>Subtotal</span>
                  <strong>₱{cartSubtotal}<span> /day</span></strong>
                </div>
                <button className="cart-drawer-checkout" onClick={goReserve}>
                  Reserve items <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      <Suspense fallback={<div className="page-loader" />}>
        <ErrorBoundary>{children}</ErrorBoundary>
      </Suspense>
      {isLoggedIn && (
        <Messages
          isOpen={isMessagesOpen}
          onClose={closeMessages}
        />
      )}
      {!PUBLIC_ROUTES.includes(pathname) && <BottomNav />}
      {!PUBLIC_ROUTES.includes(pathname) && <RentalAssistant />}
      <SessionTimeoutBanner />
    </div>
  )
}

GetLayout.propTypes = { children: PropTypes.node }

export default function App() {
  const { isLoggedIn, user } = useApp()
  const [appLoaded, setAppLoaded] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAppLoaded(true), 800)
    return () => clearTimeout(timer)
  }, [])

  if (!appLoaded) {
    return <LoadingScreen onLoaded={() => setAppLoaded(true)} />
  }

  return (
    <ErrorBoundary>
    <Suspense fallback={<div className="page-loader" />}>
      <Routes>
        <Route path="/login" element={isLoggedIn ? <Navigate to={user?.role === 'Staff' || user?.loginType === 'Staff' ? '/staff' : '/home'} replace /> : <AuthPage />} />
        <Route path="/register" element={isLoggedIn ? <Navigate to={user?.role === 'Staff' || user?.loginType === 'Staff' ? '/staff' : '/home'} replace /> : <AuthPage />} />
        <Route
          path="/owner/login"
          element={isLoggedIn
            ? <Navigate to={user?.role === 'Owner' ? '/messages' : '/home'} replace />
            : <OwnerAuthPage />}
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-reset-code" element={<VerifyResetCode />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/landing" element={isLoggedIn ? <Navigate to={user?.role === 'Staff' || user?.loginType === 'Staff' ? '/staff' : '/home'} replace /> : <Landing />} />
        <Route path="/" element={isLoggedIn ? <Navigate to={user?.role === 'Staff' || user?.loginType === 'Staff' ? '/staff' : '/home'} replace /> : <Landing />} />
        <Route path="/home" element={isLoggedIn ? <GetLayout><Home /></GetLayout> : <Navigate to="/" replace />} />
        <Route path="/dashboard" element={isLoggedIn ? <Navigate to="/home" replace /> : <Navigate to="/" replace />} />
        <Route path="/search" element={<GetLayout><Search /></GetLayout>} />
        <Route path="/item/:id" element={<GetLayout><ItemDetails /></GetLayout>} />
        <Route path="/reserve/:id" element={isLoggedIn ? <GetLayout><Reserve /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/checkout" element={isLoggedIn ? <GetLayout><Checkout /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/booking-confirmation/:id" element={isLoggedIn ? <GetLayout><BookingConfirmation /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/my-rentals" element={isLoggedIn ? <GetLayout><MyRentals /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/messages" element={isLoggedIn ? <GetLayout><Home /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/notifications" element={isLoggedIn ? <GetLayout><Notifications /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/profile" element={isLoggedIn ? <GetLayout><Profile /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/favorites" element={isLoggedIn ? <GetLayout><Favorites /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/account-settings" element={isLoggedIn ? <GetLayout><AccountSettings /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/privacy-settings" element={isLoggedIn ? <GetLayout><PrivacySettings /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/data-permissions" element={isLoggedIn ? <GetLayout><DataPermissions /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/activity-status" element={isLoggedIn ? <GetLayout><ActivityStatus /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/notifications-settings" element={isLoggedIn ? <GetLayout><NotificationPrefs /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/personal-info" element={isLoggedIn ? <GetLayout><PersonalInfo /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/help-support" element={isLoggedIn ? <GetLayout><HelpSupport /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/extend-rental/:id" element={isLoggedIn ? <GetLayout><ExtendRental /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/extend-rental-pending/:id" element={isLoggedIn ? <GetLayout><ExtendRentalPending /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/return-review/:id" element={isLoggedIn ? <GetLayout><ReturnReview /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/change-password" element={isLoggedIn ? <GetLayout><ChangePassword /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/2fa" element={isLoggedIn ? <GetLayout><TwoFactorAuth /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/login-activity" element={isLoggedIn ? <GetLayout><LoginActivity /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/connected-apps" element={isLoggedIn ? <GetLayout><ConnectedApps /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/delete-account" element={isLoggedIn ? <GetLayout><DeleteAccount /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/delete-account-success" element={isLoggedIn ? <GetLayout><DeleteAccountSuccess /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/delete-account-request" element={isLoggedIn ? <Navigate to="/delete-account" replace /> : <Navigate to="/login" replace />} />
        <Route path="/download-data" element={isLoggedIn ? <GetLayout><DownloadData /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/submit-request" element={isLoggedIn ? <GetLayout><SubmitRequest /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/privacy-policy" element={isLoggedIn ? <GetLayout><LegalPage type="privacy-policy" /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/terms-of-service" element={isLoggedIn ? <GetLayout><LegalPage type="terms-of-service" /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/cookie-policy" element={isLoggedIn ? <GetLayout><LegalPage type="cookie-policy" /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/dpa" element={isLoggedIn ? <GetLayout><LegalPage type="dpa" /></GetLayout> : <Navigate to="/login" replace />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverview />} />
          <Route path="applications" element={<AdminStaffApplications />} />
          <Route path="staff" element={<AdminStaff />} />
          <Route path="customers" element={<Customers />} />
          <Route path="earnings" element={<AdminEarnings />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="reviews" element={<AdminReviews />} />
          <Route path="notifications" element={<AdminNotifications />} />
          <Route path="reports" element={<Reports />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="profile" element={<AdminProfile />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<StaffOverview />} />
          <Route path="rental-requests" element={<StaffRentalRequests />} />
          <Route path="assisted-booking" element={<StaffAssistedBooking />} />
          <Route path="bookings" element={<StaffBookings />} />
          <Route path="active-tracking" element={<ActiveTracking />} />
          <Route path="listings" element={<StaffListings />} />
          <Route path="categories" element={<CategoriesSearch />} />
          <Route path="messages" element={<StaffMessages />} />
          <Route path="profile" element={<StaffProfile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
    </ErrorBoundary>
  )
}
