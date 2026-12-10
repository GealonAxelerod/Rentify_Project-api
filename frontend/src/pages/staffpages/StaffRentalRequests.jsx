import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Package,
  Tag,
  User,
  RefreshCw,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import '../adminpages/AdminRentalRequests.css'

function toTab(status) {
  if (status === 'submitted' || status === 'under_review') return 'pending'
  if (status === 'ready' || status === 'active' || status === 'completed') return 'accepted'
  if (status === 'cancelled') return 'declined'
  return 'pending'
}

function formatPHP(n) {
  return '₱' + Number(n).toLocaleString()
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function initials(name) {
  return (name || '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

export default function StaffRentalRequests() {
  const [activeTab, setActiveTab] = useState('all')
  const [search, setSearch]       = useState('')
  const [bookings, setBookings]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')
  const [updating, setUpdating]   = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/staff/bookings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load bookings'))
      const data = await res.json()
      setBookings(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message || 'Could not load bookings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  async function updateStatus(id, newStatus, reason = undefined) {
    setUpdating(id)
    setError('')
    try {
      const payload = reason ? { status: newStatus, reason } : { status: newStatus }
      const res = await apiFetch(`/api/staff/bookings/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Update failed'))
      const updated = await res.json()
      setBookings(prev => prev.map(b => (b.id === id ? updated : b)))
      if (typeof BroadcastChannel !== 'undefined') {
        const listCh = new BroadcastChannel('rentify_listings_sync')
        listCh.postMessage('updated')
        listCh.close()
        const rentalCh = new BroadcastChannel('rentify_rentals_sync')
        rentalCh.postMessage('updated')
        rentalCh.close()
      }
      setRejectTarget(null)
      setRejectReason('')
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdating(null)
    }
  }

  const filtered = useMemo(() => bookings.filter(b => {
    if (activeTab !== 'all' && toTab(b.status) !== activeTab) return false
    const q = search.toLowerCase()
    return !q ||
      b.renterName?.toLowerCase().includes(q) ||
      b.itemTitle?.toLowerCase().includes(q) ||
      b.paymentMethod?.toLowerCase().includes(q)
  }), [bookings, activeTab, search])

  const counts = {
    all:      bookings.length,
    pending:  bookings.filter(b => toTab(b.status) === 'pending').length,
    accepted: bookings.filter(b => toTab(b.status) === 'accepted').length,
    declined: bookings.filter(b => toTab(b.status) === 'declined').length,
  }

  return (
    <div className="rr-root">

      <div className="rr-page-header">
        <div>
          <h1 className="rr-page-title">Rental Requests</h1>
          <p className="rr-page-subtitle">Review and manage incoming rental requests from customers.</p>
        </div>
        <div className="rr-header-controls">
          <div className="rr-search-wrap">
            <Search size={15} className="rr-search-icon" />
            <input
              className="rr-search"
              placeholder="Search by customer, item, or payment…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button className="rr-filter-btn" onClick={fetchBookings}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      <div className="rr-summary-cards">
        <div className="rr-summary-card rr-sc-pending">
          <span className="rr-sc-icon"><Clock size={20} /></span>
          <div><p className="rr-sc-label">Pending</p><p className="rr-sc-value">{counts.pending}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-accepted">
          <span className="rr-sc-icon"><CheckCircle2 size={20} /></span>
          <div><p className="rr-sc-label">Accepted</p><p className="rr-sc-value">{counts.accepted}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-declined">
          <span className="rr-sc-icon"><XCircle size={20} /></span>
          <div><p className="rr-sc-label">Declined</p><p className="rr-sc-value">{counts.declined}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-total">
          <span className="rr-sc-icon"><Package size={20} /></span>
          <div><p className="rr-sc-label">Total Requests</p><p className="rr-sc-value">{bookings.length}</p></div>
        </div>
      </div>

      <div className="rr-main-card">
        <div className="rr-card-header">
          <div>
            <h2 className="rr-card-title">Rental Requests Management</h2>
            <p className="rr-card-subtitle">Review customer requests and take action.</p>
          </div>
        </div>

        <div className="rr-tabs-bar">
          {[
            { key: 'all',      label: 'All',      color: 'blue'   },
            { key: 'pending',  label: 'Pending',  color: 'orange' },
            { key: 'accepted', label: 'Accepted', color: 'green'  },
            { key: 'declined', label: 'Declined', color: 'red'    },
          ].map(t => (
            <button
              key={t.key}
              className={`rr-tab ${activeTab === t.key ? 'rr-tab-active' : ''}`}
              onClick={() => setActiveTab(t.key)}
              data-color={t.color}
            >
              {t.label}
              <span className={`rr-tab-count rr-tc-${t.color}`}>{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 20px' }}>{error}</div>}

        {loading ? (
          <div className="rr-empty"><Clock size={28} color="#CBD5E1" /><p>Loading bookings…</p></div>
        ) : (
          <div className="rr-list">
            {filtered.length === 0 ? (
              <div className="rr-empty">
                <CheckCircle2 size={36} color="#CBD5E1" />
                <p>{activeTab === 'all' ? 'No rental requests' : `No ${activeTab} requests`}</p>
              </div>
            ) : filtered.map(b => (
              <div key={b.id} className="rr-request-card">
                <div className="rr-item-top">
                  <div className="rr-customer">
                    <span className="rr-avatar" style={{ background: '#6366F1' }}>
                      {initials(b.renterName)}
                    </span>
                    <div className="rr-customer-info">
                      <p className="rr-customer-name">{b.renterName}</p>
                      <p className="rr-item-name">{b.itemTitle}</p>
                    </div>
                  </div>
                  <div className="rr-meta-right">
                    <span className="rr-price">{formatPHP(b.total)}</span>
                    <span className={`rr-status-badge rr-status-${toTab(b.status)}`}>
                      {(b.status || '').replace(/_/g, ' ') || 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="rr-chips">
                  <span className="rr-chip rr-chip-blue">
                    <Calendar size={12} />
                    {formatDate(b.startDate)} – {formatDate(b.endDate)}
                  </span>
                  <span className="rr-chip rr-chip-blue">
                    <Tag size={12} />
                    {b.paymentMethod?.toUpperCase()}
                  </span>
                  {b.renterEmail && (
                    <span className="rr-chip rr-chip-blue">
                      <User size={12} />
                      {b.renterEmail}
                    </span>
                  )}
                </div>

                {toTab(b.status) === 'pending' && (
                  <div className="rr-actions">
                    {b.status === 'submitted' && (
                      <button className="rr-filter-btn" disabled={updating === b.id}
                        onClick={() => updateStatus(b.id, 'under_review')}>
                        <Clock size={14} /> Under Review
                      </button>
                    )}
                    <button className="rr-btn-decline" disabled={updating === b.id}
                      onClick={() => { setRejectTarget(b); setRejectReason('') }}>
                      <XCircle size={14} /> Reject
                    </button>
                    <button className="rr-btn-approve" disabled={updating === b.id}
                      onClick={() => updateStatus(b.id, 'active')}>
                      <CheckCircle2 size={14} />
                      {updating === b.id ? 'Updating…' : 'Accept'}
                    </button>
                  </div>
                )}
                {toTab(b.status) === 'accepted' && (
                  <div className="rr-actions">
                    <span className="rr-accepted-note">
                      <CheckCircle2 size={14} color="#059669" /> {b.status === 'completed' ? 'Returned & completed' : 'Booking confirmed'}
                    </span>
                    {b.status !== 'completed' && (
                      <button
                        className="rr-btn-approve"
                        disabled={updating === b.id}
                        onClick={() => updateStatus(b.id, 'completed')}
                      >
                        <CheckCircle2 size={14} />
                        {updating === b.id ? 'Updating…' : 'Mark Returned'}
                      </button>
                    )}
                  </div>
                )}
                {toTab(b.status) === 'declined' && (
                  <div className="rr-actions">
                    <span className="rr-declined-note">
                      <XCircle size={14} color="#DC2626" /> Request rejected / declined
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {rejectTarget && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 100,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          }}
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#fff', borderRadius: 16, maxWidth: 420, width: '100%', padding: 22,
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.2)',
            }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
              Reject Rental Request
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#475569' }}>
              Rejecting <strong>{rejectTarget.itemTitle}</strong> for {rejectTarget.renterName} will move it to the customer&apos;s Cancelled tab with a rejection notice and refund option.
            </p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Optional reason for rejection (e.g. Item unavailable or under maintenance)"
              rows={3}
              maxLength={300}
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #CBD5E1',
                fontSize: 13, marginBottom: 14, resize: 'vertical', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="rr-filter-btn"
                onClick={() => setRejectTarget(null)}
                disabled={updating === rejectTarget.id}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rr-btn-decline"
                disabled={updating === rejectTarget.id}
                onClick={() => updateStatus(rejectTarget.id, 'rejected', rejectReason.trim() || undefined)}
              >
                <XCircle size={14} />
                {updating === rejectTarget.id ? 'Rejecting…' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
