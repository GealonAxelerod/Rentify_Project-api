import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { RefreshCw, X } from 'lucide-react'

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
    const q = search.toLowerCase()
    return !q ||
      b.renterName?.toLowerCase().includes(q) ||
      b.itemTitle?.toLowerCase().includes(q) ||
      String(b.id).includes(q)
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
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Booking details" onClick={() => setSelectedBooking(null)}>
          <div className="table-card" style={{ padding: 24, maxWidth: 440, width: '90%', margin: '10vh auto' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>Booking BK{String(selectedBooking.id).padStart(3, '0')}</h2>
              <button type="button" className="textbtn" onClick={() => setSelectedBooking(null)} aria-label="Close booking details"><X size={18} /></button>
            </div>
            <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
              <p><strong>Renter:</strong> {selectedBooking.renterName} ({selectedBooking.renterEmail || 'N/A'})</p>
              <p><strong>Item:</strong> {selectedBooking.itemTitle}</p>
              <p><strong>Dates:</strong> {formatDate(selectedBooking.startDate)} – {formatDate(selectedBooking.endDate)}</p>
              <p><strong>Status:</strong> {statusLabel(selectedBooking.status)}</p>
              <p><strong>Payment:</strong> {selectedBooking.paymentMethod?.toUpperCase() || 'N/A'} · ₱{Number(selectedBooking.total || 0).toFixed(2)}</p>
              {selectedBooking.trackingNumber && <p><strong>Tracking Ref:</strong> {selectedBooking.trackingNumber}</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
