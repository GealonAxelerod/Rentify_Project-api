import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardCheck,
  Wallet,
  BarChart2,
  Star,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Users,
  Shield,
} from 'lucide-react'
import { useAdmin } from '../contexts/AdminContext'
import { useApp } from '../contexts/AppContext'
import '../pages/adminpages/Admin.css'
import RentifyLogo from './RentifyLogo'
import LogoutConfirmationModal from './LogoutConfirmationModal'

// ── Sidebar navigation (rental ops + marketplace pages moved to /staff) ──
const NAV_SECTIONS = [
  {
    label: 'Workspace',
    items: [
      { to: '/admin',                label: 'Overview',         Icon: LayoutDashboard, end: true },
    ],
  },
  {
    label: 'Accounts',
    items: [
      { to: '/admin/applications',   label: 'Applications',     Icon: ClipboardCheck },
      { to: '/admin/staff',          label: 'Staff',            Icon: Shield },
      { to: '/admin/customers',      label: 'Customers',        Icon: Users },
    ],
  },
  {
    label: 'Business',
    items: [
      { to: '/admin/earnings',      label: 'Earnings & Payments', Icon: Wallet },
      { to: '/admin/analytics',     label: 'Analytics',           Icon: BarChart2 },
      { to: '/admin/reviews',       label: 'Reviews',             Icon: Star },
      { to: '/admin/notifications', label: 'Notifications',       Icon: Bell },
    ],
  },
]

export default function AdminLayout() {
  const { admin, isAdmin, adminLogout } = useAdmin()
  const { theme, toggleTheme } = useApp()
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

  if (!isAdmin) return <Navigate to="/admin/login" replace />

  return (
    <div className="admin-shell">

      {/* ════════════════════════════════════════
          HEADER  (pure white, bordered)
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

          <Link to="/admin" className="admin-header-brand">
            <RentifyLogo size={34} />
            <span className="admin-header-brand-name">Rentify</span>
            <span className="admin-header-brand-badge">Admin</span>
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
            onClick={() => navigate('/admin/profile')}
            aria-label="Open admin profile"
          >
            <span className="admin-header-avatar">{admin.avatar}</span>
            <span className="admin-header-username">{admin.name}</span>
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
                  <span className="admin-header-avatar">{admin.avatar}</span>
                  <div>
                    <p className="admin-hdd-name">{admin.name}</p>
                    <p className="admin-hdd-email">{admin.email}</p>
                  </div>
                </div>
                <div className="admin-hdd-divider" />
                <button
                  className="admin-hdd-item"
                  role="menuitem"
                  onClick={() => { setHamburgerOpen(false); navigate('/admin/settings') }}
                >
                  <Settings size={15} />
                  Account &amp; Settings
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
          await adminLogout()
          navigate('/admin/login', { replace: true })
        }}
        role="Admin"
        userName={admin.name}
        userEmail={admin.email}
        userAvatar={admin.avatar}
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
          <nav className="admin-nav" aria-label="Admin navigation">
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
