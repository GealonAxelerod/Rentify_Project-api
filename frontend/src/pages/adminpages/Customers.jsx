import { useEffect, useState, useCallback } from 'react'
import './Customers.css'
import { Users, UserCheck, UserX, Search, Eye, RefreshCw } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

function formatDate(isoString) {
  if (!isoString) return '—'
  try {
    return new Date(isoString).toLocaleDateString('en-PH', {
      month: 'short', day: 'numeric', year: 'numeric'
    })
  } catch { return '—' }
}

export default function Customers() {
  const [customers, setCustomers]           = useState([])
  const [loading, setLoading]               = useState(true)
  const [error, setError]                   = useState('')
  const [searchTerm, setSearchTerm]         = useState('')
  const [statusFilter, setStatusFilter]     = useState('All')
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [toggling, setToggling]             = useState(null)

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/customers')
      if (!res.ok) throw new Error('Failed to load customers')
      setCustomers(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  async function toggleStatus(customer) {
    setToggling(customer.id)
    setError('')
    const newStatus = customer.status === 'active' ? 'inactive' : 'active'
    try {
      const res = await apiFetch(`/api/admin/customers/${customer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to update customer status'))
      const updated = await res.json()
      setCustomers(prev => prev.map(c => c.id === customer.id ? updated : c))
      setSelectedCustomer(prev => prev?.id === customer.id ? updated : prev)
    } catch (err) {
      setError(err.message || 'Failed to update customer status')
    } finally {
      setToggling(null)
    }
  }

  const filtered = customers.filter(c => {
    const q = searchTerm.toLowerCase()
    const matchSearch = !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'All' ||
      c.status.toLowerCase() === statusFilter.toLowerCase()
    return matchSearch && matchStatus
  })

  const activeCount   = customers.filter(c => c.status === 'active').length
  const inactiveCount = customers.filter(c => c.status === 'inactive').length

  return (
    <div className="cu-page">
      <div className="cu-header">
        <div>
          <h1>Customers</h1>
          <p>View and manage customers registered on Rentify.</p>
        </div>
        <button onClick={fetchCustomers} className="cu-refresh-btn">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Summary */}
      <div className="cu-summary">
        <div className="cu-summary-card cu-sc-blue">
          <div className="cu-summary-icon total"><Users size={20} /></div>
          <div><p>Total Customers</p><h2>{customers.length}</h2></div>
        </div>
        <div className="cu-summary-card cu-sc-green">
          <div className="cu-summary-icon active"><UserCheck size={20} /></div>
          <div><p>Active Customers</p><h2>{activeCount}</h2></div>
        </div>
        <div className="cu-summary-card cu-sc-orange">
          <div className="cu-summary-icon inactive"><UserX size={20} /></div>
          <div><p>Inactive Customers</p><h2>{inactiveCount}</h2></div>
        </div>
      </div>

      <div className="cu-content">
        <div className="cu-content-header">
          <div>
            <h2>Customer List</h2>
            <p>View registered customer information.</p>
          </div>
        </div>

        <div className="cu-toolbar">
          <div className="cu-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search customer name or email..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="cu-filter">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="All">All Customers</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 20px' }}>{error}</div>}

        <div className="cu-table-wrapper">
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-3)' }}>Loading customers…</div>
          ) : (
            <table className="cu-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Email Address</th>
                  <th>Phone Number</th>
                  <th>Date Joined</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length > 0 ? filtered.map(c => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{c.email}</td>
                    <td>{c.phone ?? '—'}</td>
                    <td>{formatDate(c.joinedDate)}</td>
                    <td>
                      <span className={`cu-status ${c.status.toLowerCase()}`}>
                        {c.status.charAt(0).toUpperCase() + c.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      <button
                        className="cu-view-btn"
                        title="View customer"
                        onClick={() => setSelectedCustomer(c)}
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="6" className="cu-empty">No customers found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Detail Modal */}
      {selectedCustomer && (
        <div className="cu-modal-overlay" onClick={() => setSelectedCustomer(null)}>
          <div className="cu-modal" onClick={e => e.stopPropagation()}>
            <div className="cu-modal-header">
              <h2>Customer Details</h2>
              <button className="cu-modal-close" onClick={() => setSelectedCustomer(null)}>×</button>
            </div>
            <div className="cu-modal-body">
              <p><strong>Name:</strong> {selectedCustomer.name}</p>
              <p><strong>Email:</strong> {selectedCustomer.email}</p>
              <p><strong>Phone:</strong> {selectedCustomer.phone ?? '—'}</p>
              <p><strong>Date Joined:</strong> {formatDate(selectedCustomer.joinedDate)}</p>
              <p>
                <strong>Status:</strong>{' '}
                <span className={`cu-status ${selectedCustomer.status.toLowerCase()}`}>
                  {selectedCustomer.status.charAt(0).toUpperCase() + selectedCustomer.status.slice(1)}
                </span>
              </p>
              <button
                className={`cu-toggle-btn ${selectedCustomer.status === 'active' ? 'deactivate' : 'activate'}`}
                disabled={toggling === selectedCustomer.id}
                onClick={() => toggleStatus(selectedCustomer)}
              >
                {toggling === selectedCustomer.id
                  ? 'Updating…'
                  : selectedCustomer.status === 'active' ? 'Deactivate Account' : 'Activate Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
