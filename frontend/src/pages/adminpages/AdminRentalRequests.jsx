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
  CalendarCheck,
  Navigation,
  RefreshCw,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { getAdminExtensionRequests, reviewExtensionRequest } from '../../lib/extensionRequests'
import { useApp } from '../../contexts/AppContext'
import './AdminRentalRequests.css'

// Map DB status → UI tab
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

function formatShortDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function initials(name) {
  return (name || '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

export default function AdminRentalRequests() {
  const { rentals, updateRental, addNotification } = useApp()
  const [activeTab, setActiveTab] = useState('pending')
  const [search, setSearch]       = useState('')
  const [bookings, setBookings]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')
  const [updating, setUpdating]   = useState(null)
  const [refundRequests, setRefundRequests] = useState([])
  const [refundLoading, setRefundLoading] = useState(true)
  const [refundError, setRefundError] = useState('')
  const [updatingRefund, setUpdatingRefund] = useState(null)
  const [extensionRequests, setExtensionRequests] = useState([])
  const [extensionLoading, setExtensionLoading] = useState(true)
  const [extensionError, setExtensionError] = useState('')
  const [updatingExtension, setUpdatingExtension] = useState(null)

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/bookings')
      if (!res.ok) throw new Error('Failed to load bookings')
      setBookings(await res.json())
    } catch (err) {
      setError(err.message || 'Could not load bookings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  const fetchRefundRequests = useCallback(async () => {
    setRefundLoading(true)
    setRefundError('')
    try {
      const response = await apiFetch('/api/admin/refund-requests')
      if (!response.ok) throw new Error(await getApiErrorMessage(response, 'Failed to load refund requests'))
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error('Refund request data is invalid')
      setRefundRequests(data)
    } catch (err) {
      setRefundError(err.message || 'Could not load refund requests')
    } finally {
      setRefundLoading(false)
    }
  }, [])

  useEffect(() => { fetchRefundRequests() }, [fetchRefundRequests])

  const fetchExtensionRequests = useCallback(() => {
    setExtensionLoading(true)
    setExtensionError('')
    try {
      setExtensionRequests(getAdminExtensionRequests())
    } catch (err) {
      setExtensionError(err.message || 'Could not load extension requests')
    } finally {
      setExtensionLoading(false)
    }
  }, [])

  useEffect(() => { fetchExtensionRequests() }, [fetchExtensionRequests])
  useEffect(() => {
    const handleStorage = event => {
      if (event.key === 'rentify_demo_extension_requests') fetchExtensionRequests()
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [fetchExtensionRequests])

  function updateExtensionStatus(request, status) {
    setUpdatingExtension(request.id)
    setExtensionError('')
    try {
      const updatedRequest = reviewExtensionRequest(request.id, status)
      setExtensionRequests(previous => previous.map(item => item.id === updatedRequest.id ? updatedRequest : item))
      addNotification({
        type: status === 'approved' ? 'extension_approved' : 'extension_rejected',
        customerId: updatedRequest.customerId,
        title: updatedRequest.customerNotification.title,
        message: updatedRequest.customerNotification.message,
      })
      if (status === 'approved') {
        const rental = rentals.find(item => String(item.id) === String(updatedRequest.rentalId))
        if (rental) {
          updateRental(rental.id, {
            status: 'active',
            endDate: formatShortDate(updatedRequest.requestedEndDate),
            extendedEndDate: updatedRequest.requestedEndDate,
            extensionStatus: 'approved',
            extensionPending: false,
            extended: true,
          })
        }
      } else {
        const rental = rentals.find(item => String(item.id) === String(updatedRequest.rentalId))
        if (rental) updateRental(rental.id, { extensionStatus: 'rejected', extensionPending: false })
      }
    } catch (err) {
      setExtensionError(err.message || 'Unable to update extension request')
    } finally {
      setUpdatingExtension(null)
    }
  }

  async function updateStatus(id, newStatus) {
    setUpdating(id)
    try {
      const csrf = await apiFetch('/api/auth/csrf')
      const { token } = await csrf.json()
      const res = await apiFetch(`/api/admin/bookings/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error('Update failed')
      const updated = await res.json()
      setBookings(prev => prev.map(b => b.id === id ? updated : b))
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdating(null)
    }
  }

  async function updateRefundStatus(id, status) {
    setUpdatingRefund(id)
    setRefundError('')
    try {
      const csrf = await apiFetch('/api/auth/csrf')
      const { token } = await csrf.json()
      const response = await apiFetch(`/api/admin/refund-requests/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ status }),
      })
      if (!response.ok) throw new Error(await getApiErrorMessage(response, 'Unable to update refund request'))
      const data = await response.json()
      setRefundRequests(previous => previous.map(request => request.id === id ? data : request))
    } catch (err) {
      setRefundError(err.message || 'Unable to update refund request')
    } finally {
      setUpdatingRefund(null)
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

      {/* Page Header */}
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
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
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

      {/* Main Card */}
      <div className="rr-main-card">
        <div className="rr-card-header">
          <div>
            <h2 className="rr-card-title">Rental Requests Management</h2>
            <p className="rr-card-subtitle">Review customer requests and take action.</p>
          </div>
        </div>

        {/* Tabs */}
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

                {/* Top row */}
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

                {/* Chips */}
                <div className="rr-chips">
                  <span className="rr-chip rr-chip-blue">
                    <Calendar size={12} />
                    {formatDate(b.startDate)} – {formatDate(b.endDate)}
                  </span>
                  <span className="rr-chip rr-chip-blue">
                    <Tag size={12} />
                    {b.paymentMethod?.toUpperCase()}
                  </span>
                  <span className="rr-chip rr-chip-blue">
                    <User size={12} />
                    {b.renterEmail}
                  </span>
                </div>

                {/* Actions */}
                {toTab(b.status) === 'pending' && (
                  <div className="rr-actions">
                    <button className="rr-btn-decline" disabled={updating === b.id}
                      onClick={() => updateStatus(b.id, 'cancelled')}>
                      <XCircle size={14} /> Decline
                    </button>
                    <button className="rr-btn-approve" disabled={updating === b.id}
                      onClick={() => updateStatus(b.id, 'active')}>
                      <CheckCircle2 size={14} />
                      {updating === b.id ? 'Updating…' : 'Approve'}
                    </button>
                  </div>
                )}
                {toTab(b.status) === 'accepted' && (
                  <div className="rr-actions">
                    <span className="rr-accepted-note">
                      <CheckCircle2 size={14} color="#059669" /> Booking confirmed
                    </span>
                  </div>
                )}
                {toTab(b.status) === 'declined' && (
                  <div className="rr-actions">
                    <span className="rr-declined-note">
                      <XCircle size={14} color="#DC2626" /> Request declined
                    </span>
                  </div>
                )}

              </div>
            ))}
          </div>
        )}
      </div>

      <section className="rr-main-card rr-refund-queue" aria-label="Refund requests for admin review">
        <div className="rr-card-header rr-refund-queue-header">
          <div>
            <h2 className="rr-card-title">Refund Requests</h2>
            <p className="rr-card-subtitle">Review customer requests for cancelled rentals.</p>
          </div>
          <button className="rr-filter-btn" onClick={fetchRefundRequests} disabled={refundLoading}>
            <RefreshCw size={15} />
            {refundLoading ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {refundError && <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{refundError}</div>}

        {refundLoading ? (
          <div className="rr-empty"><Clock size={28} color="#CBD5E1" /><p>Loading refund requests…</p></div>
        ) : refundRequests.length === 0 ? (
          <div className="rr-empty"><CheckCircle2 size={36} color="#CBD5E1" /><p>No refund requests to review</p></div>
        ) : (
          <div className="rr-list">
            {refundRequests.map(request => (
              <article className="rr-request-card rr-refund-request-card" key={request.id}>
                <div className="rr-item-top">
                  <div className="rr-customer">
                    <span className="rr-avatar" style={{ background: '#2563EB' }}>
                      {initials(request.customerName || request.customerEmail || 'Customer')}
                    </span>
                    <div className="rr-customer-info">
                      <p className="rr-customer-name">{request.customerName || `Customer ${request.customerId}`}</p>
                      <p className="rr-item-name">{request.productName}</p>
                    </div>
                  </div>
                  <div className="rr-meta-right">
                    <span className="rr-price">{formatPHP(request.amount)}</span>
                    <span className={`rr-status-badge rr-refund-status--${request.status || 'pending'}`}>
                      {request.status ? request.status.charAt(0).toUpperCase() + request.status.slice(1) : 'Pending'}
                    </span>
                  </div>
                </div>

                <div className="rr-refund-details">
                  <p><strong>Rental ID:</strong> {request.rentalId}</p>
                  {request.customerEmail && <p><strong>Customer:</strong> {request.customerEmail}</p>}
                  <p><strong>Phone:</strong> {request.phoneNumber}</p>
                  <p><strong>Reason:</strong> {request.reason}</p>
                  <p><strong>Submitted:</strong> {formatDate(request.createdAt)}</p>
                </div>

                {request.status === 'pending' ? (
                  <div className="rr-actions">
                    <button className="rr-btn-decline" disabled={updatingRefund === request.id}
                      onClick={() => updateRefundStatus(request.id, 'rejected')}>
                      <XCircle size={14} /> Reject
                    </button>
                    <button className="rr-btn-approve" disabled={updatingRefund === request.id}
                      onClick={() => updateRefundStatus(request.id, 'approved')}>
                      <CheckCircle2 size={14} />
                      {updatingRefund === request.id ? 'Updating…' : 'Approve Request'}
                    </button>
                  </div>
                ) : (
                  <p className="rr-refund-reviewed-note">
                    {request.status === 'approved' ? 'Request approved for processing.' : 'Request rejected.'}
                    {' '}No refund is issued automatically.
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rr-main-card rr-extension-queue" aria-label="Extension requests for admin review">
        <div className="rr-card-header rr-refund-queue-header">
          <div>
            <h2 className="rr-card-title">Extension Requests</h2>
            <p className="rr-card-subtitle">Review requested rental date changes before they take effect.</p>
          </div>
          <button className="rr-filter-btn" onClick={fetchExtensionRequests} disabled={extensionLoading}>
            <RefreshCw size={15} />
            {extensionLoading ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {extensionError && <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{extensionError}</div>}
        {extensionLoading ? (
          <div className="rr-empty"><Clock size={28} color="#CBD5E1" /><p>Loading extension requests…</p></div>
        ) : extensionRequests.length === 0 ? (
          <div className="rr-empty"><CheckCircle2 size={36} color="#CBD5E1" /><p>No extension requests to review</p></div>
        ) : (
          <div className="rr-list">
            {extensionRequests.map(request => (
              <article className="rr-request-card rr-extension-request-card" key={request.id}>
                <div className="rr-item-top">
                  <div className="rr-customer">
                    <span className="rr-avatar" style={{ background: '#2563EB' }}>
                      {initials(request.customerName || request.customerEmail || 'Customer')}
                    </span>
                    <div className="rr-customer-info">
                      <p className="rr-customer-name">{request.customerName}</p>
                      <p className="rr-item-name">{request.productName} · Rental #{request.rentalId}</p>
                    </div>
                  </div>
                  <div className="rr-meta-right">
                    <span className="rr-price">{formatPHP(request.additionalAmount)}</span>
                    <span className={`rr-status-badge rr-extension-status--${request.status}`}>
                      {request.status === 'pending' ? 'Pending Approval' : request.status}
                    </span>
                  </div>
                </div>
                <div className="rr-extension-details">
                  <p><strong>Customer:</strong> {request.customerEmail}</p>
                  <p><strong>Original rental:</strong> {formatDate(request.originalStartDate)} – {formatDate(request.originalEndDate)}</p>
                  <p><strong>Requested extension:</strong> {formatDate(request.requestedStartDate)} – {formatDate(request.requestedEndDate)} ({request.extensionDays} days)</p>
                  <p><strong>Additional payment:</strong> {formatPHP(request.additionalAmount)} <span>(rental {formatPHP(request.rentalAmount)} + fees and tax)</span></p>
                  <p><strong>Payment method:</strong> {request.paymentMethod?.toUpperCase()}</p>
                </div>
                {request.status === 'pending' ? (
                  <div className="rr-actions">
                    <button className="rr-btn-decline" disabled={updatingExtension === request.id}
                      onClick={() => updateExtensionStatus(request, 'rejected')}>
                      <XCircle size={14} /> Reject
                    </button>
                    <button className="rr-btn-approve" disabled={updatingExtension === request.id}
                      onClick={() => updateExtensionStatus(request, 'approved')}>
                      <CheckCircle2 size={14} />
                      {updatingExtension === request.id ? 'Updating…' : 'Approve Extension'}
                    </button>
                  </div>
                ) : (
                  <p className={`rr-extension-reviewed-note rr-extension-reviewed-note--${request.status}`}>
                    {request.status === 'approved'
                      ? `Approved. The existing rental now ends ${formatDate(request.requestedEndDate)}.`
                      : `Rejected. The original rental end date remains ${formatDate(request.originalEndDate)}.`}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Bottom panels */}
      <div className="rr-bottom-grid">
        <div className="rr-info-card">
          <div className="rr-info-header">
            <div className="rr-info-icon rr-info-blue"><CalendarCheck size={18} /></div>
            <div>
              <h3 className="rr-info-title">Bookings</h3>
              <p className="rr-info-sub">Confirmed rentals in progress</p>
            </div>
          </div>
          <div className="rr-info-stats">
            <div className="rr-info-stat">
              <span className="rr-info-stat-value">{bookings.filter(b => b.status === 'active').length}</span>
              <span className="rr-info-stat-label">Active</span>
            </div>
            <div className="rr-info-stat-div" />
            <div className="rr-info-stat">
              <span className="rr-info-stat-value">{bookings.filter(b => b.status === 'submitted').length}</span>
              <span className="rr-info-stat-label">Pending</span>
            </div>
            <div className="rr-info-stat-div" />
            <div className="rr-info-stat">
              <span className="rr-info-stat-value">{bookings.filter(b => b.status === 'completed').length}</span>
              <span className="rr-info-stat-label">Completed</span>
            </div>
          </div>
        </div>

        <div className="rr-info-card">
          <div className="rr-info-header">
            <div className="rr-info-icon rr-info-violet"><Navigation size={18} /></div>
            <div>
              <h3 className="rr-info-title">Active Tracking</h3>
              <p className="rr-info-sub">Items currently on rental</p>
            </div>
          </div>
          <div className="rr-tracking-list">
            {bookings.filter(b => b.status === 'active').slice(0, 3).map(b => (
              <div key={b.id} className="rr-tracking-item">
                <span className="rr-tracking-dot" style={{ background: '#6366F1' }} />
                <div className="rr-tracking-info">
                  <p className="rr-tracking-name">{b.itemTitle}</p>
                  <p className="rr-tracking-due">Due: {formatDate(b.endDate)}</p>
                </div>
              </div>
            ))}
            {bookings.filter(b => b.status === 'active').length === 0 && (
              <p style={{ color: 'var(--ink-3)', fontSize: 13 }}>No active rentals</p>
            )}
          </div>
        </div>
      </div>

    </div>
  )
}
