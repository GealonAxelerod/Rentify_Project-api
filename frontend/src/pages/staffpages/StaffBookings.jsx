import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { RefreshCw, X, User, Package, Calendar, CreditCard, Hash } from 'lucide-react'

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function statusLabel(status) {
  const map = {
    submitted:    'Pending',
    under_review: 'Under Review',
    ready:        'Ready',
    active:       'Confirmed',
    completed:    'Completed',
    cancelled:    'Cancelled',
  }
  return map[status] ?? status
}

function statusClass(status) {
  const map = {
    submitted:    'pending',
    under_review: 'pending',
    ready:        'approved',
    active:       'confirmed',
    completed:    'completed',
    cancelled:    'cancelled',
  }
  return map[status] ?? status
}

export default function StaffBookings() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState('')
  const [search, setSearch]     = useState('')
  const [selectedBooking, setSelectedBooking] = useState(null)

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/staff/bookings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load bookings'))
      const data = await res.json()
      setBookings(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  const filtered = bookings.filter(b => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const formattedId = `bk${String(b.id).padStart(3, '0')}`
    const formattedDate = formatDate(b.startDate).toLowerCase()
    const statusText = statusLabel(b.status).toLowerCase()
    return (
      formattedId.includes(q) ||
      String(b.id).includes(q) ||
      (b.renterName || '').toLowerCase().includes(q) ||
      (b.itemTitle || '').toLowerCase().includes(q) ||
      formattedDate.includes(q) ||
      statusText.includes(q) ||
      (b.status || '').toLowerCase().includes(q)
    )
  })

  return (
    <section className="page">
      <div className="page-title">
        <div>
          <h1>Bookings</h1>
          <p>Track and manage rental transactions.</p>
        </div>
        <button
          onClick={fetchBookings}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-2)', cursor: 'pointer', fontSize: 13 }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="panel table-panel">
        <div className="toolbar">
          <input
            placeholder="Search bookings..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 20px' }}>{error}</div>}

        {loading ? (
          <div style={{ padding: 24, color: 'var(--ink-3)', textAlign: 'center' }}>Loading bookings…</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Renter</th>
                <th>Item</th>
                <th>Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-3)' }}>No bookings found.</td></tr>
              ) : filtered.map(b => (
                <tr key={b.id}>
                  <td>BK{String(b.id).padStart(3, '0')}</td>
                  <td>{b.renterName}</td>
                  <td>{b.itemTitle}</td>
                  <td>{formatDate(b.startDate)}</td>
                  <td>
                    <span className={`status ${statusClass(b.status)}`}>
                      {statusLabel(b.status)}
                    </span>
                  </td>
                  <td><button type="button" className="textbtn" onClick={() => setSelectedBooking(b)}>Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selectedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Booking details"
          onClick={() => setSelectedBooking(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.74)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 1000,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 500,
              background: 'var(--surface)',
              border: '1.5px solid rgba(59, 130, 246, 0.45)',
              borderRadius: 20,
              overflow: 'hidden',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55), 0 0 40px rgba(59, 130, 246, 0.22)',
              color: 'var(--ink-1)',
            }}
          >
            {/* Radiant header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '20px 24px',
                background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.22), rgba(99, 102, 241, 0.14))',
                borderBottom: '1px solid rgba(59, 130, 246, 0.25)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <h2 style={{ fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-0.01em' }}>
                  Booking BK{String(selectedBooking.id).padStart(3, '0')}
                </h2>
                <span className={`status ${statusClass(selectedBooking.status)}`}>
                  {statusLabel(selectedBooking.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close booking details"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--ink-2)',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={17} />
              </button>
            </div>

            {/* Detail rows */}
            <div style={{ padding: '22px 24px', display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border-light)' }}>
                <User size={17} style={{ color: '#60A5FA', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-3)', marginBottom: 2 }}>Renter</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{selectedBooking.renterName}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>{selectedBooking.renterEmail || 'N/A'}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border-light)' }}>
                <Package size={17} style={{ color: '#60A5FA', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-3)', marginBottom: 2 }}>Item</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{selectedBooking.itemTitle}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border-light)' }}>
                <Calendar size={17} style={{ color: '#60A5FA', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-3)', marginBottom: 2 }}>Rental Dates</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {formatDate(selectedBooking.startDate)} – {formatDate(selectedBooking.endDate)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderRadius: 12, background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(59, 130, 246, 0.1))', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CreditCard size={17} style={{ color: '#34D399' }} />
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-3)' }}>Payment</div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{selectedBooking.paymentMethod?.toUpperCase() || 'N/A'}</div>
                  </div>
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#34D399' }}>
                  ₱{Number(selectedBooking.total || 0).toFixed(2)}
                </div>
              </div>

              {selectedBooking.trackingNumber && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border-light)', fontSize: 13 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-3)' }}>
                    <Hash size={14} /> Tracking Ref
                  </span>
                  <strong style={{ color: '#38BDF8', letterSpacing: '0.03em' }}>{selectedBooking.trackingNumber}</strong>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                style={{
                  marginTop: 4,
                  width: '100%',
                  padding: '11px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'var(--accent)',
                  color: '#fff',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
