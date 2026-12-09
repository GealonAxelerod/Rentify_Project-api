import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Users,
  RefreshCw,
  Mail,
  Shield,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import './AdminRentalRequests.css'
import './AdminStaffApplications.css'

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function AdminStaff() {
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toggling, setToggling] = useState(null)

  const loadStaff = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/staff')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load staff members'))
      const rows = await res.json()
      setStaff(Array.isArray(rows) ? rows : [])
    } catch (err) {
      setError(err.message || 'Could not load staff members')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadStaff() }, [loadStaff])

  async function toggleStaffStatus(member) {
    setToggling(member.staffId)
    setError('')
    const isCurrentlyActive = member.status ? member.status === 'active' : member.isActive !== false
    const newStatus = isCurrentlyActive ? 'inactive' : 'active'
    try {
      const res = await apiFetch(`/api/admin/staff/${member.staffId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not update staff status'))
      const updated = await res.json()
      setStaff(prev => prev.map(s => s.staffId === member.staffId ? updated : s))
    } catch (err) {
      setError(err.message || 'Could not update staff status')
    } finally {
      setToggling(null)
    }
  }

  const counts = useMemo(() => ({
    total: staff.length,
    withApplication: staff.filter(s => s.applicationId).length,
    recentlyCreated: staff.filter(s => {
      if (!s.createdAt) return false
      const days = (Date.now() - new Date(s.createdAt).getTime()) / (1000 * 60 * 60 * 24)
      return days <= 7
    }).length,
  }), [staff])

  return (
    <div className="rr-root">

      {/* Page Header */}
      <div className="rr-page-header">
        <div>
          <h1 className="rr-page-title">Staff Members</h1>
          <p className="rr-page-subtitle">View all admin-approved staff accounts.</p>
        </div>
        <div className="rr-header-controls">
          <button className="rr-filter-btn" onClick={loadStaff}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="rr-summary-cards">
        <div className="rr-summary-card rr-sc-total">
          <span className="rr-sc-icon"><Users size={20} /></span>
          <div><p className="rr-sc-label">Total Staff</p><p className="rr-sc-value">{counts.total}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-accepted">
          <span className="rr-sc-icon"><CheckCircle2 size={20} /></span>
          <div><p className="rr-sc-label">Linked to Application</p><p className="rr-sc-value">{counts.withApplication}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-pending">
          <span className="rr-sc-icon"><Clock size={20} /></span>
          <div><p className="rr-sc-label">Created This Week</p><p className="rr-sc-value">{counts.recentlyCreated}</p></div>
        </div>
      </div>

      {/* Main Card */}
      <div className="rr-main-card">
        <div className="rr-card-header">
          <div>
            <h2 className="rr-card-title">Staff Directory</h2>
            <p className="rr-card-subtitle">All admin-approved staff accounts. Approved applicants can sign in directly with their email and password.</p>
          </div>
        </div>

        {loading && (
          <div className="rr-empty" style={{ padding: '40px 0' }}>
            <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        )}

        {error && (
          <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{error}</div>
        )}

        <div className="rr-list">
          {!loading && staff.length === 0 ? (
            <div className="rr-empty">
              <Users size={36} color="#CBD5E1" />
              <p>No staff members yet</p>
              <p className="muted" style={{ fontSize: '12px', marginTop: '4px' }}>
                Staff accounts are created when applications are approved in the Applications page.
              </p>
            </div>
          ) : staff.map(member => {
            const isActive = member.status ? member.status === 'active' : member.isActive !== false
            return (
            <article className="rr-request-card" key={member.staffId} style={{ borderLeftColor: isActive ? '#10B981' : '#EF4444' }}>

              {/* Top row */}
              <div className="rr-item-top">
                <div className="rr-customer">
                  <span className="rr-avatar" style={{ background: isActive ? '#10B981' : '#EF4444' }}>
                    <Shield size={16} />
                  </span>
                  <div className="rr-customer-info">
                    <p className="rr-customer-name">{member.staffUserName}</p>
                    <p className="rr-item-name">{member.staffEmail}</p>
                  </div>
                </div>
                <div className="rr-meta-right">
                  <span className="rr-time-ago">Created {formatDate(member.createdAt) || '—'}</span>
                  <span className={`rr-status-badge ${isActive ? 'rr-status-accepted' : 'rr-status-declined'}`}>
                    {isActive ? 'Active Staff' : 'Deactivated'}
                  </span>
                </div>
              </div>

              {/* Chips */}
              <div className="rr-chips">
                <span className="rr-chip rr-chip-blue">
                  <Mail size={12} />
                  {member.staffEmail}
                </span>
                {member.applicationId && (
                  <span className="rr-chip rr-chip-blue">
                    Application #{member.applicationId}
                  </span>
                )}
              </div>

              {/* Status note & actions */}
              <div className="rr-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                {isActive ? (
                  <span className="rr-accepted-note">
                    <CheckCircle2 size={14} color="#059669" /> Staff account active — can sign in with email and password
                  </span>
                ) : (
                  <span className="rr-declined-note">
                    <XCircle size={14} color="#DC2626" /> Account deactivated — login blocked until reactivated
                  </span>
                )}
                <button
                  className={isActive ? 'rr-btn-decline' : 'rr-btn-approve'}
                  disabled={toggling === member.staffId}
                  onClick={() => toggleStaffStatus(member)}
                >
                  {isActive ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
                  {toggling === member.staffId
                    ? 'Updating…'
                    : isActive ? 'Deactivate Account' : 'Activate Account'}
                </button>
              </div>

            </article>
            )
          })}
        </div>
      </div>

    </div>
  )
}
