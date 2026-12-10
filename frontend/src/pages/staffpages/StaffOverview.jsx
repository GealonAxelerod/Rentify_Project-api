import { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Clock,
  Package,
  CalendarCheck,
  MessageSquare,
  ChevronRight,
  Wind,
  Navigation,
  AlertCircle,
  CheckCircle2,
  SendHorizonal,
} from 'lucide-react'
import { useApp } from '../../contexts/AppContext'
import { apiFetch, isDemoMode } from '../../lib/api'
import { getStaffComplaintThreads } from '../../lib/staffMessages'
import '../adminpages/AdminOverview.css'
import './StaffOverview.css'

const lastMessageOf = thread => (Array.isArray(thread?.messages) && thread.messages.length > 0
  ? thread.messages[thread.messages.length - 1]
  : null)

const timeAgoLabel = iso => {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export default function StaffOverview() {
  const navigate = useNavigate()
  const { user } = useApp()
  const [threads, setThreads] = useState([])
  const [bookings, setBookings] = useState([])
  const [listings, setListings] = useState([])

  const loadThreads = useCallback(async () => {
    try {
      if (isDemoMode) {
        setThreads(getStaffComplaintThreads())
        return
      }
      const res = await apiFetch('/api/staff/messages')
      if (res.ok) {
        const data = await res.json()
        setThreads(Array.isArray(data.threads) ? data.threads : [])
      }
    } catch { setThreads([]) }
  }, [])

  const loadBookings = useCallback(async () => {
    try {
      const res = await apiFetch('/api/staff/bookings')
      if (res.ok) {
        const data = await res.json()
        setBookings(Array.isArray(data) ? data : [])
      }
    } catch { /* non-fatal — counts default to 0 */ }
  }, [])

  const loadListings = useCallback(async () => {
    try {
      const res = await apiFetch('/api/staff/listings')
      if (res.ok) {
        const data = await res.json()
        setListings(Array.isArray(data) ? data : [])
      }
    } catch { /* non-fatal — counts default to 0 */ }
  }, [])

  useEffect(() => {
    loadThreads()
    loadBookings()
    loadListings()
    const handleUpdated = () => loadThreads()
    window.addEventListener('storage', handleUpdated)
    window.addEventListener('rentify:staff-messages-updated', handleUpdated)
    return () => {
      window.removeEventListener('storage', handleUpdated)
      window.removeEventListener('rentify:staff-messages-updated', handleUpdated)
    }
  }, [loadThreads, loadBookings, loadListings])

  const openThreads = useMemo(() => threads.filter(t => t.status === 'open'), [threads])
  const pendingBookings = bookings.filter(b => b.status === 'submitted' || b.status === 'under_review')
  const activeRentals = bookings.filter(b => b.status === 'active').length
  const activeListingsCount = listings.filter(l => l.isFeatured || l.status === 'active' || l.status === 'approved').length

  const stats = [
    {
      key: 'complaints',
      variant: 'orange',
      icon: AlertCircle,
      label: 'Open Complaints',
      value: openThreads.length,
      change: openThreads.length > 0 ? 'needs a reply' : 'all caught up',
      to: '/staff/messages',
    },
    {
      key: 'requests',
      variant: 'blue',
      icon: Clock,
      label: 'Pending Requests',
      value: pendingBookings.length,
      change: 'awaiting review',
      to: '/staff/rental-requests',
    },
    {
      key: 'rentals',
      variant: 'green',
      icon: CalendarCheck,
      label: 'Active Rentals',
      value: activeRentals,
      change: 'in progress now',
      to: '/staff/bookings',
    },
    {
      key: 'listings',
      variant: 'violet',
      icon: Package,
      label: 'Listings',
      value: listings.length > 0 ? activeListingsCount : '—',
      change: 'on the marketplace',
      to: '/staff/listings',
    },
  ]

  const latestComplaints = openThreads.slice(0, 3)

  return (
    <div className="ov-root">

      {/* ── Page header ── */}
      <div className="ov-header">
        <div className="ov-header-left">
          <h1 className="ov-title">Staff Dashboard</h1>
          <p className="ov-subtitle">Welcome back, {user?.name ? user.name.split(' ')[0] : 'team'} — here is what needs your attention today.</p>
        </div>
        <div className="ov-header-right">
          <span className="ov-date">{new Date().toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
          <button className="ov-add-btn" onClick={() => navigate('/staff/messages')}>
            <MessageSquare size={15} />
            {openThreads.length > 0 ? `${openThreads.length} complaint${openThreads.length === 1 ? '' : 's'} to answer` : 'No open complaints'}
          </button>
        </div>
      </div>

      {/* ── Stat cards ── */}
      <div className="ov-stats">
        {stats.map(stat => (
          <button
            key={stat.key}
            className={`ov-stat-card ov-stat-${stat.variant} ov-stat-link`}
            onClick={() => navigate(stat.to)}
            aria-label={`Open ${stat.label}`}
          >
            <div className="ov-stat-body">
              <div className="ov-stat-top">
                <span className="ov-stat-label">{stat.label}</span>
                <span className={`ov-stat-icon ov-icon-${stat.variant}`}>
                  <stat.icon size={18} />
                </span>
              </div>
              <p className="ov-stat-value">{stat.value}</p>
              <span className={`ov-stat-change muted`}>{stat.change}</span>
            </div>
          </button>
        ))}
      </div>

      {/* ── Mid grid: pending requests + recent complaints ── */}
      <div className="ov-mid-grid">

        {/* Pending rental requests */}
        <div className="ov-card ov-requests-card">
          <div className="ov-card-header">
            <div>
              <h2 className="ov-card-title">Rental Requests</h2>
              <p className="ov-card-subtitle">Latest requests waiting for review.</p>
            </div>
            <button className="ov-manage-link" onClick={() => navigate('/staff/rental-requests')}>
              View all
            </button>
          </div>
          <div className="ov-requests-list">
            {pendingBookings.length === 0 ? (
              <div className="so-complaints-empty">
                <CheckCircle2 size={30} color="#10B981" />
                <p>No pending requests right now.</p>
              </div>
            ) : pendingBookings.slice(0, 3).map(b => (
              <div className="ov-request-item" key={b.id}>
                <div className="ov-request-top">
                  <div className="ov-request-customer">
                    <span className="ov-avatar" style={{ background: '#6366F1' }}>
                      {(b.renterName || '').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="ov-request-name">{b.renterName}</p>
                      <p className="ov-request-item-name">{b.itemTitle}</p>
                    </div>
                  </div>
                  <div className="ov-request-meta">
                    <span className="ov-request-price">₱{Number(b.total).toLocaleString()}</span>
                  </div>
                </div>
                <div className="ov-request-details">
                  <span className="ov-request-detail-chip"><Clock size={12} /> {b.paymentMethod?.toUpperCase()}</span>
                </div>
                <div className="ov-request-actions">
                  <button className="ov-btn-review" onClick={() => navigate('/staff/rental-requests')}>
                    Review <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent complaints (live from the messaging layer) */}
        <div className="ov-card ov-listings-card">
          <div className="ov-card-header">
            <div>
              <h2 className="ov-card-title">Recent Complaints</h2>
              <p className="ov-card-subtitle">Customers reaching out through the staff inbox.</p>
            </div>
            <button className="ov-manage-link" onClick={() => navigate('/staff/messages')}>
              Open inbox
            </button>
          </div>
          <div className="so-complaints-list">
            {latestComplaints.length === 0 ? (
              <div className="so-complaints-empty">
                <CheckCircle2 size={30} color="#10B981" />
                <p>No open complaints — nice work.</p>
              </div>
            ) : latestComplaints.map(thread => {
              const lastMessage = lastMessageOf(thread)
              const answered = lastMessage ? lastMessage.from === 'staff' : false
              return (
                <button
                  key={thread.id}
                  className="so-complaint-item"
                  onClick={() => navigate('/staff/messages')}
                >
                  <div className="so-complaint-avatar">{(thread.customerName || 'Customer').split(' ').map(part => part[0] || '').join('').slice(0, 2).toUpperCase()}</div>
                  <div className="so-complaint-info">
                    <p className="so-complaint-name">{thread.customerName || 'Customer'}</p>
                    <p className="so-complaint-subject">{thread.subject}</p>
                    <p className="so-complaint-preview">{answered ? 'Replied — waiting for the customer' : (lastMessage ? lastMessage.text : thread.subject)}</p>
                  </div>
                  <div className="so-complaint-meta">
                    <span className={`so-complaint-flag ${answered ? 'answered' : ''}`}>
                      {answered ? 'Replied' : 'Needs reply'}
                    </span>
                    <span className="so-complaint-time">{timeAgoLabel(lastMessage ? lastMessage.sentAt : thread.createdAt)}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Bottom grid: support queue + quick links ── */}
      <div className="ov-bottom-grid">
        <div className="ov-card so-queue-card">
          <div className="ov-card-header">
            <div>
              <h2 className="ov-card-title">Support Queue</h2>
              <p className="ov-card-subtitle">Open complaints, most recent first.</p>
            </div>
            <button className="ov-manage-link" onClick={() => navigate('/staff/messages')}>
              <SendHorizonal size={14} style={{ verticalAlign: -2, marginRight: 4 }} />Message all
            </button>
          </div>
          <div className="so-queue-list">
            {openThreads.length === 0 ? (
              <div className="so-complaints-empty">
                <CheckCircle2 size={30} color="#10B981" />
                <p>Everything is resolved. Check back later.</p>
              </div>
            ) : openThreads.map(thread => (
              <button key={thread.id} className="so-queue-item" onClick={() => navigate('/staff/messages')}>
                <span className="so-queue-id">{thread.id}</span>
                <span className="so-queue-subject">{thread.subject}</span>
                <span className="so-queue-name">{thread.customerName}</span>
                <span className="so-queue-time">{timeAgoLabel(lastMessageOf(thread)?.sentAt || thread.createdAt)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="ov-card so-links-card">
          <div className="ov-card-header">
            <div>
              <h2 className="ov-card-title">Quick Links</h2>
              <p className="ov-card-subtitle">Jump straight to a workspace page.</p>
            </div>
          </div>
          <div className="so-links-list">
            {[
              { to: '/staff/rental-requests', label: 'Rental Requests', desc: 'Review, approve or decline rental requests.', Icon: Clock },
              { to: '/staff/bookings', label: 'Bookings', desc: 'Upcoming and active rental bookings.', Icon: CalendarCheck },
              { to: '/staff/active-tracking', label: 'Active Tracking', desc: 'Track items out in the wild right now.', Icon: Navigation },
              { to: '/staff/listings', label: 'Listings', desc: 'Browse and manage marketplace listings.', Icon: Package },
              { to: '/staff/categories', label: 'Categories & Search', desc: 'Organize categories and search.', Icon: Wind },
              { to: '/staff/messages', label: 'Messages & Complaints', desc: `Answer customer complaints${openThreads.length ? ` (${openThreads.length} open)` : ''}.`, Icon: MessageSquare },
            ].map(link => (
              <button key={link.to} className="so-link-item" onClick={() => navigate(link.to)}>
                <span className="so-link-icon" style={{ background: 'var(--accent-softer)', color: 'var(--accent)' }}>
                  <link.Icon size={16} />
                </span>
                <span className="so-link-text">
                  <strong>{link.label}</strong>
                  <small>{link.desc}</small>
                </span>
                <ChevronRight size={15} className="so-link-arrow" />
              </button>
            ))}
          </div>
        </div>
      </div>

    </div>
  )
}
