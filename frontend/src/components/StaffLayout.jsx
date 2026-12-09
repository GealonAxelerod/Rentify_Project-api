import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardList,
  CalendarCheck,
  MapPin,
  Package,
  Tag,
  MessageSquare,
  UserPlus,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Settings,
} from 'lucide-react'
import { useApp } from '../contexts/AppContext'
import '../pages/adminpages/Admin.css'
import RentifyLogo from './RentifyLogo'
import LogoutConfirmationModal from './LogoutConfirmationModal'

// ── Staff sidebar navigation ──
const NAV_SECTIONS = [
  {
    label: 'Workspace',
    items: [
      { to: '/staff',                  label: 'Overview',        Icon: LayoutDashboard, end: true },
      { to: '/staff/rental-requests',  label: 'Rental Requests', Icon: ClipboardList },
      { to: '/staff/assisted-booking', label: 'Kiosk Booking',   Icon: UserPlus },
      { to: '/staff/bookings',         label: 'Bookings',        Icon: CalendarCheck },
      { to: '/staff/active-tracking', label: 'Active Tracking', Icon: MapPin },
    ],
  },
  {
    label: 'Marketplace',
    items: [
      { to: '/staff/listings',   label: 'Listings',           Icon: Package },
      { to: '/staff/categories', label: 'Categories & Search', Icon: Tag },
    ],
  },
  {
    label: 'Support',
    items: [
      { to: '/staff/messages', label: 'Messages & Complaints', Icon: MessageSquare },
    ],
  },
]

export default function StaffLayout() {
  const { user, isLoggedIn, logout, theme, toggleTheme } = useApp()
  const navigate = useNavigate()

  const [sidebarOpen, setSidebarOpen]   = useState(false)   // mobile drawer
  const [hamburgerOpen, setHamburgerOpen] = useState(false) // header dropdown
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false)

  const hamburgerRef = useRef(null)
  const hamburgerButtonRef = useRef(null)

  // Close hamburger dropdown on outside click
  useEffect(() => {
    if (!hamburgerOpen) return
    function handle(e) {
      if (hamburgerRef.current && !hamburgerRef.current.contains(e.target)) {
        setHamburgerOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [hamburgerOpen])

  // Only staff sessions may enter the staff workspace.
  if (!isLoggedIn || user?.role !== 'Staff') return <Navigate to="/login" replace />

  const displayName = user?.name || 'Staff'
  const displayEmail = user?.email || ''
  const avatar = user?.avatar || displayName.slice(0, 2).toUpperCase()

  return (
    <div className="admin-shell">

      {/* ════════════════════════════════════════
          HEADER  (shared admin-* shell styles)
          ════════════════════════════════════════ */}
      <header className="admin-header">

        {/* Left: mobile sidebar toggle + logo */}
        <div className="admin-header-left">
          <button
            className="admin-sidebar-toggle"
            onClick={() => setSidebarOpen(p => !p)}
            aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            aria-expanded={sidebarOpen}
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <Link to="/staff" className="admin-header-brand">
            <RentifyLogo size={34} />
            <span className="admin-header-brand-name">Rentify</span>
            <span className="admin-header-brand-badge">Staff</span>
          </Link>
        </div>

        {/* Right: theme toggle, avatar name + hamburger */}
        <div className="admin-header-right">
          <button
            className="admin-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            style={{ width: 36, height: 36 }}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button
            className="admin-header-user"
            onClick={() => navigate('/staff/profile')}
            aria-label="Open staff profile"
          >
            <span className="admin-header-avatar">{avatar}</span>
            <span className="admin-header-username">{displayName}</span>
          </button>

          {/* Hamburger button + dropdown */}
          <div className="admin-hamburger-wrap" ref={hamburgerRef}>
            <button
              ref={hamburgerButtonRef}
              className={`admin-hamburger-btn ${hamburgerOpen ? 'is-open' : ''}`}
              onClick={() => setHamburgerOpen(p => !p)}
              aria-label="Open menu"
              aria-expanded={hamburgerOpen}
            >
              <span />
              <span />
              <span />
            </button>

            {hamburgerOpen && (
              <div className="admin-hamburger-dropdown" role="menu">
                <div className="admin-hdd-user">
                  <span className="admin-header-avatar">{avatar}</span>
                  <div>
                    <p className="admin-hdd-name">{displayName}</p>
                    <p className="admin-hdd-email">{displayEmail}</p>
                  </div>
                </div>
                <div className="admin-hdd-divider" />
                <button
                  className="admin-hdd-item"
                  role="menuitem"
                  onClick={() => { setHamburgerOpen(false); navigate('/staff/profile') }}
                >
                  <Settings size={15} />
                  Profile
                </button>
                <div className="admin-hdd-divider" />
                <button
                  className="admin-hdd-item admin-hdd-signout"
                  role="menuitem"
                  onClick={() => {
                    setHamburgerOpen(false)
                    setLogoutConfirmationOpen(true)
                  }}
                >
                  <LogOut size={15} />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <LogoutConfirmationModal
        open={logoutConfirmationOpen}
        onClose={() => setLogoutConfirmationOpen(false)}
        onConfirm={async () => {
          setLogoutConfirmationOpen(false)
          await logout()
          navigate('/login', { replace: true })
        }}
        role="Staff"
        userName={displayName}
        userEmail={displayEmail}
        userAvatar={avatar}
        returnFocusRef={hamburgerButtonRef}
      />

      {/* ════════════════════════════════════════
          BODY  (sidebar + main)
          ════════════════════════════════════════ */}
      <div className="admin-body">

        {/* Mobile overlay */}
        {sidebarOpen && (
          <div
            className="admin-sidebar-overlay"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* ── Sidebar (white, light) ── */}
        <aside className={`admin-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
          <nav className="admin-nav" aria-label="Staff navigation">
            {NAV_SECTIONS.map((section) => (
              <div key={section.label} className="admin-nav-section">
                <p className="admin-nav-section-label">{section.label}</p>
                {section.items.map(({ to, label, Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        {/* ── Main content ── */}
        <main className="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
