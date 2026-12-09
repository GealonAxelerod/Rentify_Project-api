import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Inbox,
  FilePlus2,
  PackageCheck,
  Flag,
  CalendarDays,
  AlertTriangle,
  Wallet,
  RefreshCw,
  CheckCheck,
  UserPlus,
  UserX,
  UserCheck,
  Radio,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { subscribeAdminNotificationStream } from '../../lib/adminNotificationStream'
import './AdminNotifications.css'

// Map notification type names → icon meta
const EVENT_META = {
  CustomerRegistered:  { icon: UserPlus,      cls: 'ann-ic-blue' },
  AccountDeactivated:  { icon: UserX,         cls: 'ann-ic-red' },
  AccountActivated:    { icon: UserCheck,     cls: 'ann-ic-teal' },
  StaffApplication:    { icon: FilePlus2,     cls: 'ann-ic-blue' },
  StaffApproved:       { icon: UserCheck,     cls: 'ann-ic-teal' },
  StaffAccountCreated: { icon: FilePlus2,     cls: 'ann-ic-teal' },
  request:             { icon: FilePlus2,     cls: 'ann-ic-blue' },
  tracking:            { icon: PackageCheck,  cls: 'ann-ic-teal' },
  flagged:             { icon: Flag,          cls: 'ann-ic-orange' },
  booking:             { icon: CalendarDays,  cls: 'ann-ic-blue' },
  overdue:             { icon: AlertTriangle, cls: 'ann-ic-red' },
  payout:              { icon: Wallet,        cls: 'ann-ic-violet' },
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
  const [streamStatus, setStreamStatus] = useState('connecting')
  const [markingAll, setMarkingAll] = useState(false)

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/notifications')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load notifications'))
      const rows = await res.json()
      setNotifications(Array.isArray(rows) ? rows : [])
    } catch (err) {
      if (!silent) setError(err.message || 'Could not load notifications')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNotifications()

    const unsubscribe = subscribeAdminNotificationStream({
      onStatusChange: setStreamStatus,
      onNotification: (incoming) => {
        if (!incoming || !incoming.notificationId) return
        setNotifications(prev => {
          if (prev.some(n => n.notificationId === incoming.notificationId)) return prev
          return [incoming, ...prev]
        })
      },
    })

    // Fallback poll every 30s in case SSE was temporarily interrupted
    const poll = setInterval(() => loadNotifications({ silent: true }), 30000)

    return () => {
      unsubscribe()
      clearInterval(poll)
    }
  }, [loadNotifications])

  async function markRead(notificationId) {
    setNotifications(prev => prev.map(n =>
      n.notificationId === notificationId && !n.readAt
        ? { ...n, readAt: new Date().toISOString() }
        : n
    ))
    try {
      await apiFetch(`/api/admin/notifications/${notificationId}/read`, { method: 'PUT' })
    } catch {
      // optimistic UI already updated; next sync will reconcile
    }
  }

  async function markAllRead() {
    setMarkingAll(true)
    const now = new Date().toISOString()
    setNotifications(prev => prev.map(n => n.readAt ? n : { ...n, readAt: now }))
    try {
      await apiFetch('/api/admin/notifications/read-all', { method: 'PUT' })
    } finally {
      setMarkingAll(false)
    }
  }

  // Map backend Notification / AdminNotificationDto → display shape
  const mapped = useMemo(() => notifications.map(n => {
    const typeName = n.typeName ?? n.notificationType?.typeName ?? 'Notification'
    return {
      id: n.notificationId,
      event: typeName,
      detail: n.message,
      received: formatTimestamp(n.createdAt),
      state: n.readAt ? 'read' : 'unread',
      typeName,
    }
  }), [notifications])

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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 600,
              color: streamStatus === 'live' ? '#10B981' : 'var(--ink-3)',
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--surface-1)',
            }}
          >
            <Radio size={13} />
            {streamStatus === 'live' ? 'Live' : streamStatus === 'reconnecting' ? 'Reconnecting…' : 'Syncing'}
          </span>
          <button
            className="ann-refresh-btn"
            onClick={() => loadNotifications()}
            title="Refresh notifications"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </div>

      {/* ── Inbox card ── */}
      <div className="ann-inbox-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
        {counts.unread > 0 && (
          <button
            type="button"
            className="ann-page-btn"
            onClick={markAllRead}
            disabled={markingAll}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <CheckCheck size={14} />
            {markingAll ? 'Marking…' : 'Mark all as read'}
          </button>
        )}
      </div>

      {/* ── Main card ── */}
      <div className="ann-main-card">
        <div className="ann-card-header">
          <div>
            <h2 className="ann-card-title">Admin alerts</h2>
            <p className="ann-card-subtitle">
              Real-time system, account, rental, and support events.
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
                    <tr
                      key={n.id}
                      className="ann-row"
                      onClick={() => n.state === 'unread' && markRead(n.id)}
                      style={{ cursor: n.state === 'unread' ? 'pointer' : 'default' }}
                      title={n.state === 'unread' ? 'Click to mark as read' : undefined}
                    >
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
