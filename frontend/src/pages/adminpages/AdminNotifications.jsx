import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Inbox,
  FilePlus2,
  PackageCheck,
  Flag,
  CalendarDays,
  AlertTriangle,
  Wallet,
  ArrowRight,
  RefreshCw,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import './AdminNotifications.css'

// Map notification type names → icon meta
const EVENT_META = {
  request:          { icon: FilePlus2,     cls: 'ann-ic-blue' },
  tracking:         { icon: PackageCheck,  cls: 'ann-ic-teal' },
  flagged:          { icon: Flag,          cls: 'ann-ic-orange' },
  booking:          { icon: CalendarDays,  cls: 'ann-ic-blue' },
  overdue:          { icon: AlertTriangle, cls: 'ann-ic-red' },
  payout:           { icon: Wallet,        cls: 'ann-ic-violet' },
  StaffAccountCreated: { icon: FilePlus2,  cls: 'ann-ic-teal' },
}

const DEFAULT_META = { icon: Inbox, cls: 'ann-ic-blue' }

function resolveIcon(typeName) {
  if (!typeName) return DEFAULT_META
  const key = Object.keys(EVENT_META).find(k => typeName.toLowerCase().includes(k.toLowerCase()))
  return key ? EVENT_META[key] : DEFAULT_META
}

function formatTimestamp(dt) {
  if (!dt) return ''
  const d = new Date(dt)
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
}

const PAGE_SIZE = 4
const TABS = [
  { key: 'all',    label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'read',   label: 'Read' },
]

// ── Main Component ───────────────────────────────────────────
export default function AdminNotifications() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/notifications')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load notifications'))
      const rows = await res.json()
      setNotifications(Array.isArray(rows) ? rows : [])
    } catch (err) {
      setError(err.message || 'Could not load notifications')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadNotifications() }, [loadNotifications])

  // Map backend Notification → display shape
  const mapped = useMemo(() => notifications.map(n => ({
    id: n.notificationId,
    event: n.notificationType?.typeName ?? 'Notification',
    detail: n.message,
    received: formatTimestamp(n.createdAt),
    state: n.readAt ? 'read' : 'unread',
    typeName: n.notificationType?.typeName ?? '',
  })), [notifications])

  const counts = useMemo(() => ({
    all:    mapped.length,
    unread: mapped.filter(n => n.state === 'unread').length,
    read:   mapped.filter(n => n.state === 'read').length,
  }), [mapped])

  const filtered = useMemo(() => {
    if (activeTab === 'all') return mapped
    return mapped.filter(n => n.state === activeTab)
  }, [activeTab, mapped])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const pageNotifications = filtered.slice(startIndex, startIndex + PAGE_SIZE)
  const endIndex = Math.min(startIndex + PAGE_SIZE, filtered.length)

  return (
    <div className="ann-root">

      {/* ── Page Header ── */}
      <div className="ann-page-header">
        <div>
          <h1 className="ann-page-title">Notifications</h1>
          <p className="ann-page-subtitle">
            Rental events, operational reminders and your admin alert preferences.
          </p>
        </div>
        <button
          className="ann-refresh-btn"
          onClick={loadNotifications}
          title="Refresh notifications"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {/* ── Inbox card ── */}
      <div className="ann-inbox-card">
        <div className="ann-inbox-left">
          <div className="ann-inbox-icon">
            <Inbox size={20} />
          </div>
          <div>
            <h2 className="ann-inbox-title">Inbox</h2>
            <p className="ann-inbox-sub">
              {loading ? 'Loading…' : `${counts.unread} unread notification${counts.unread !== 1 ? 's' : ''} · Most recent first`}
            </p>
          </div>
        </div>
      </div>

      {/* ── Main card ── */}
      <div className="ann-main-card">
        <div className="ann-card-header">
          <div>
            <h2 className="ann-card-title">Admin alerts</h2>
            <p className="ann-card-subtitle">
              Rental, review and payout events routed to their destination pages.
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="ann-tabs-bar">
          {TABS.map(t => (
            <button
              key={t.key}
              className={`ann-tab${activeTab === t.key ? ' ann-tab-active' : ''}`}
              onClick={() => { setActiveTab(t.key); setCurrentPage(1) }}
            >
              {t.label}
              <span className="ann-tab-count">{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="ann-table-wrap">
          <table className="ann-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Received</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="ann-empty-row">
                  <td colSpan={3}>
                    <div className="ann-empty"><p>Loading notifications…</p></div>
                  </td>
                </tr>
              ) : error ? (
                <tr className="ann-empty-row">
                  <td colSpan={3}>
                    <div className="ann-empty" style={{ color: 'var(--error)' }}><p>{error}</p></div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr className="ann-empty-row">
                  <td colSpan={3}>
                    <div className="ann-empty">
                      <Inbox size={30} color="#CBD5E1" />
                      <p>No {activeTab} notifications</p>
                    </div>
                  </td>
                </tr>
              ) : (
                pageNotifications.map(n => {
                  const meta = resolveIcon(n.typeName)
                  const Icon = meta.icon
                  return (
                    <tr key={n.id} className="ann-row">
                      <td>
                        <div className="ann-event-cell">
                          <span className={`ann-event-icon ${meta.cls}`}>
                            <Icon size={15} />
                          </span>
                          <div className="ann-event-text">
                            <strong>{n.event}</strong>
                            <span>{n.detail}</span>
                          </div>
                        </div>
                      </td>
                      <td className="ann-received-cell">{n.received}</td>
                      <td>
                        <span className={`ann-pill ann-pill-${n.state}`}>
                          {n.state === 'unread' ? 'Unread' : 'Read'}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="ann-pagination">
          <span className="ann-pagination-label">
            Showing {filtered.length === 0 ? 0 : startIndex + 1}
            {filtered.length > 0 && `–${endIndex}`} of {filtered.length} notifications
          </span>
          <div className="ann-pagination-controls">
            <button
              className="ann-page-btn"
              onClick={() => setCurrentPage(page => Math.max(1, page - 1))}
              disabled={currentPage === 1}
            >
              Previous
            </button>
            <span className="ann-page-num">{currentPage}</span>
            <button
              className="ann-page-btn"
              onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}
              disabled={currentPage === totalPages}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <p className="ann-footer">
        Rentify · Admin workspace · All dates and times in Philippine Standard Time (UTC+8)
      </p>
    </div>
  )
}
