import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { RefreshCw } from 'lucide-react'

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
                  <td><button className="textbtn">Details</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
