import { useState, useEffect, useCallback } from 'react'
import './ActiveTracking.css'
import { MapPin, Package, Clock, CheckCircle, Search, RefreshCw } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Map DB status → tracking display status
function toTrackingStatus(booking) {
  if (booking.status === 'completed' || booking.status === 'cancelled') return 'Completed'
  const today = new Date()
  const end = new Date(booking.endDate)
  const diffDays = Math.ceil((end - today) / (1000 * 60 * 60 * 24))
  if (booking.status === 'active') {
    return diffDays <= 2 ? 'Due Soon' : 'Ongoing'
  }
  // submitted / under_review / ready = pending approval, show as Ongoing
  return 'Ongoing'
}

export default function ActiveTracking() {
  const [trackingData, setTrackingData] = useState([])
  const [loading, setLoading]           = useState(true)
  const [error, setError]               = useState('')
  const [searchTerm, setSearchTerm]     = useState('')
  const [activeFilter, setActiveFilter] = useState('All')

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/staff/bookings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load bookings'))
      const data = await res.json()
      if (!Array.isArray(data)) throw new Error('Unexpected response format')
      // Only show non-cancelled bookings in tracking
      const active = data.filter(b => b.status !== 'cancelled')
      setTrackingData(active.map(b => ({
        id: b.id,
        customer: b.renterName,
        item: b.itemTitle,
        startDate: formatDate(b.startDate),
        endDate: formatDate(b.endDate),
        status: toTrackingStatus(b),
      })))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  const filteredData = trackingData.filter(rental => {
    const matchesSearch =
      rental.customer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rental.item.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesFilter = activeFilter === 'All' || rental.status === activeFilter
    return matchesSearch && matchesFilter
  })

  const ongoingCount   = trackingData.filter(r => r.status === 'Ongoing').length
  const dueSoonCount   = trackingData.filter(r => r.status === 'Due Soon').length
  const completedCount = trackingData.filter(r => r.status === 'Completed').length

  return (
    <div className="at-page">
      <div className="at-header">
        <div>
          <h1>Active Tracking</h1>
          <p>Monitor rental activities and track item return schedules.</p>
        </div>
        <button
          onClick={fetchBookings}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-2)', cursor: 'pointer', fontSize: 13 }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="at-summary">
        <div className="at-summary-card at-sc-blue">
          <div className="at-summary-icon ongoing"><MapPin size={20} /></div>
          <div><p>Ongoing Rentals</p><h2>{ongoingCount}</h2></div>
        </div>
        <div className="at-summary-card at-sc-orange">
          <div className="at-summary-icon due"><Clock size={20} /></div>
          <div><p>Due Soon</p><h2>{dueSoonCount}</h2></div>
        </div>
        <div className="at-summary-card at-sc-green">
          <div className="at-summary-icon completed"><CheckCircle size={20} /></div>
          <div><p>Completed Rentals</p><h2>{completedCount}</h2></div>
        </div>
      </div>

      <div className="at-content">
        <div className="at-content-header">
          <div>
            <h2>Rental Activities</h2>
            <p>View and monitor current rental records.</p>
          </div>
        </div>

        <div className="at-toolbar">
          <div className="at-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search customer or item..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          <select value={activeFilter} onChange={e => setActiveFilter(e.target.value)}>
            <option value="All">All Status</option>
            <option value="Ongoing">Ongoing</option>
            <option value="Due Soon">Due Soon</option>
            <option value="Completed">Completed</option>
          </select>
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 0' }}>{error}</div>}

        <div className="at-table-wrapper">
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-3)' }}>Loading…</div>
          ) : (
            <table className="at-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Rental Item</th>
                  <th>Start Date</th>
                  <th>Return Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length > 0 ? filteredData.map(rental => (
                  <tr key={rental.id}>
                    <td>{rental.customer}</td>
                    <td><Package size={15} /> {rental.item}</td>
                    <td>{rental.startDate}</td>
                    <td>{rental.endDate}</td>
                    <td>
                      <span className={`at-status ${rental.status.toLowerCase().replace(' ', '-')}`}>
                        {rental.status}
                      </span>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="5" className="at-empty">No rental activities found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
