import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { RefreshCw, CheckCircle2, XCircle, Eye } from 'lucide-react'
import '../../pages/customerpages/Rentals.css'

function statusClass(status) {
  const s = (status || '').toLowerCase()
  if (s === 'active' || s === 'approved') return 'approved'
  if (s === 'rejected') return 'rejected'
  return 'pending'
}

function statusLabel(status) {
  const s = (status || '').toLowerCase()
  if (s === 'active') return 'Active'
  if (s === 'rejected') return 'Rejected'
  if (s === 'approved') return 'Approved'
  return 'Pending'
}

export default function StaffListings() {
  const [rows, setRows]           = useState([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')
  const [search, setSearch]       = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [selected, setSelected]   = useState(null)
  const [updating, setUpdating]   = useState(false)
  const [updateError, setUpdateError] = useState('')

  const fetchListings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/staff/listings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load listings'))
      const items = await res.json()
      if (!Array.isArray(items)) throw new Error('Unexpected response format')
      setRows(items)
    } catch (err) {
      setError(err.message || 'Failed to load listings')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchListings() }, [fetchListings])

  const filtered = rows.filter(item => {
    const q = search.toLowerCase()
    const matchSearch = !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.owner || '').toLowerCase().includes(q) ||
      String(item.id).includes(q)
    const matchStatus = statusFilter === 'All statuses' ||
      statusLabel(item.status) === statusFilter
    return matchSearch && matchStatus
  })

  async function handleApproval(listingId, decision) {
    setUpdating(true)
    setUpdateError('')
    try {
      const res = await apiFetch(`/api/staff/listings/${listingId}/approvals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to update listing'))
      // Optimistically update local state
      const newStatus = decision === 'approved' ? 'active' : 'rejected'
      setRows(prev => prev.map(r => r.id === listingId ? { ...r, status: newStatus } : r))
      setSelected(prev => prev ? { ...prev, status: newStatus } : null)
    } catch (err) {
      setUpdateError(err.message || 'Failed to update listing')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <section className="page">
      <div className="page-title">
        <div>
          <h1>Rental Listings</h1>
          <p>Review and manage items listed for rent.</p>
        </div>
        <button
          onClick={fetchListings}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-2)', cursor: 'pointer', fontSize: 13 }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Review modal */}
      {selected && (
        <div className="rentals-modal-overlay">
          <div className="rentals-review-panel">
            <h2>Review Listing</h2>
            <p><strong>ID:</strong> {selected.id}</p>
            <p><strong>Item:</strong> {selected.title}</p>
            <p><strong>Owner:</strong> {selected.owner}</p>
            <p><strong>Price:</strong> {selected.pricePeriod || `₱${selected.price ?? 0}/day`}</p>
            <p><strong>Status:</strong> <span className={`status ${statusClass(selected.status)}`}>{statusLabel(selected.status)}</span></p>

            {selected.imageUrl ? (
              <div className="rentals-review-images">
                <img src={selected.imageUrl} alt={selected.title} className="rentals-review-img" />
              </div>
            ) : (
              <p className="rentals-review-no-images">No images uploaded</p>
            )}

            {updateError && <p style={{ color: '#DC2626', fontSize: 13, marginTop: 8 }}>{updateError}</p>}

            <div className="rentals-review-actions">
              {statusLabel(selected.status) === 'Pending' && (
                <>
                  <button
                    className="rentals-approve-btn"
                    disabled={updating}
                    onClick={() => handleApproval(selected.id, 'approved')}
                  >
                    <CheckCircle2 size={14} /> {updating ? 'Updating…' : 'Approve'}
                  </button>
                  <button
                    className="rentals-reject-btn"
                    disabled={updating}
                    onClick={() => handleApproval(selected.id, 'rejected')}
                  >
                    <XCircle size={14} /> {updating ? 'Updating…' : 'Reject'}
                  </button>
                </>
              )}
              <button className="rentals-close-btn" onClick={() => { setSelected(null); setUpdateError('') }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="panel table-panel">
        <div className="toolbar">
          <input
            type="text"
            placeholder="Search listings..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option>All statuses</option>
            <option>Pending</option>
            <option>Active</option>
            <option>Rejected</option>
          </select>
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 20px' }}>{error}</div>}

        {loading ? (
          <div style={{ padding: 24, color: 'var(--ink-3)', textAlign: 'center' }}>Loading listings…</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Image</th>
                <th>ID</th>
                <th>Item</th>
                <th>Owner</th>
                <th>Price</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 25, color: 'var(--ink-3)' }}>
                    No listings found.
                  </td>
                </tr>
              ) : filtered.map(item => (
                <tr key={item.id}>
                  <td>
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="rentals-table-thumb" />
                    ) : (
                      <span className="rentals-table-thumb-placeholder" aria-label="No image">📷</span>
                    )}
                  </td>
                  <td>{item.id}</td>
                  <td>{item.title}</td>
                  <td>{item.owner}</td>
                  <td>{item.pricePeriod || `₱${item.price ?? 0}/day`}</td>
                  <td>
                    <span className={`status ${statusClass(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                  </td>
                  <td>
                    <button className="textbtn" onClick={() => { setSelected(item); setUpdateError('') }}>
                      <Eye size={13} style={{ verticalAlign: -2, marginRight: 4 }} />Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
