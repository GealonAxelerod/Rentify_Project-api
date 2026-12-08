import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Users,
  KeyRound,
  SendHorizonal,
  RefreshCw,
  Mail,
  Shield,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { useAdmin } from '../../contexts/AdminContext'
import { useApp } from '../../contexts/AppContext'
import RentifyModal from '../../components/RentifyModal'
import './AdminRentalRequests.css'
import './AdminStaffApplications.css'

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function timeAgo(dateStr) {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export default function AdminStaff() {
  const { addNotification } = useApp()
  const { admin } = useAdmin()
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(null)
  const [error, setError] = useState('')
  const [codeSentStaff, setCodeSentStaff] = useState(null)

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

  const counts = useMemo(() => ({
    total: staff.length,
    withApplication: staff.filter(s => s.ApplicationId).length,
    recentlyCreated: staff.filter(s => {
      if (!s.CreatedAt) return false
      const days = (Date.now() - new Date(s.CreatedAt).getTime()) / (1000 * 60 * 60 * 24)
      return days <= 7
    }).length,
  }), [staff])

  async function resetCode(staffMember) {
    if (!admin?.id) {
      setError('Sign in as an admin to reset staff codes.')
      return
    }
    setUpdating(staffMember.StaffId)
    setError('')
    try {
      const csrf = await apiFetch('/api/auth/csrf')
      const { token } = await csrf.json()
      const res = await apiFetch(`/api/admin/staff/${encodeURIComponent(staffMember.StaffId)}/reset-code`, {
        method: 'POST',
        headers: { 'X-CSRF-TOKEN': token },
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Unable to reset staff code'))
      const data = await res.json()
      setCodeSentStaff({
        email: staffMember.StaffEmail,
        name: staffMember.StaffUserName,
        message: data.message || ''
      })
      await loadStaff()
    } catch (err) {
      setError(err.message || 'Unable to reset staff code')
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="rr-root">

      {/* Page Header */}
      <div className="rr-page-header">
        <div>
          <h1 className="rr-page-title">Staff Members</h1>
          <p className="rr-page-subtitle">View all staff accounts and manage their staff codes.</p>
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
        <div className="rr-summary-card rr-sc-pending">
          <span className="rr-sc-icon"><AlertCircle size={20} /></span>
          <div><p className="rr-sc-label">Action Required</p><p className="rr-sc-value">0</p></div>
        </div>
      </div>

      {/* Main Card */}
      <div className="rr-main-card">
        <div className="rr-card-header">
          <div>
            <h2 className="rr-card-title">Staff Directory</h2>
            <p className="rr-card-subtitle">All admin-approved staff accounts. Use Reset Code to re-email their staff code if needed.</p>
          </div>
        </div>

        {loading && <div className="rr-empty" style={{ padding: '40px 0' }}><RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} /></div>}

        {error && <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{error}</div>}

        <div className="rr-list">
          {!loading && staff.length === 0 ? (
            <div className="rr-empty">
              <Users size={36} color="#CBD5E1" />
              <p>No staff members yet</p>
              <p className="muted" style={{ fontSize: '12px', marginTop: '4px' }}>
                Staff accounts are created when applications are approved in the Applications page.
              </p>
            </div>
          ) : staff.map(member => (
            <article className="rr-request-card" key={member.StaffId} style={{ borderLeftColor: '#10B981' }}>

              {/* Top row: Name | Created */}
              <div className="rr-item-top">
                <div className="rr-customer">
                  <span className="rr-avatar" style={{ background: '#10B981' }}>
                    <Shield size={16} />
                  </span>
                  <div className="rr-customer-info">
                    <p className="rr-customer-name">{member.StaffUserName}</p>
                    <p className="rr-item-name">{member.StaffEmail}</p>
                  </div>
                </div>
                <div className="rr-meta-right">
                  <span className="rr-time-ago">Created {formatDate(member.CreatedAt) || '—'}</span>
                  <span className="rr-status-badge rr-status-accepted">
                    Active Staff
                  </span>
                </div>
              </div>

              {/* Chips */}
              <div className="rr-chips">
                <span className="rr-chip rr-chip-blue">
                  <Mail size={12} />
                  {member.StaffEmail}
                </span>
                {member.ApplicationId && (
                  <span className="rr-chip rr-chip-blue">
                    <KeyRound size={12} />
                    Application #{member.ApplicationId}
                  </span>
                )}
                {member.OriginalCustomerEmail && (
                  <span className="rr-chip rr-chip-blue">
                    <Clock size={12} />
                    Original: {member.OriginalCustomerEmail}
                  </span>
                )}
              </div>

              {/* Actions */}
              <div className="rr-actions">
                <span className="rr-accepted-note">
                  <CheckCircle2 size={14} color="#059669" /> Staff account active — can reset code if needed
                </span>
                <button
                  className="rr-filter-btn"
                  disabled={updating === member.StaffId}
                  onClick={() => resetCode(member)}
                  style={{ fontSize: '0.8rem', padding: '4px 10px' }}
                >
                  <SendHorizonal size={13} />
                  {updating === member.StaffId ? 'Sending…' : 'Reset code'}
                </button>
              </div>

            </article>
          ))}
        </div>
      </div>

      {/* "Staff Code Reset!" confirmation after resetting */}
      {codeSentStaff && (
        <RentifyModal
          title="Staff Code Reset!"
          subtitle="Code re-emailed successfully"
          icon={SendHorizonal}
          onClose={() => setCodeSentStaff(null)}
          closeLabel="Close reset confirmation"
        >
          <div className="rr-app-code-panel">
            <p>
              A new staff code has been generated and emailed to <strong>{codeSentStaff.email}</strong>
              for <strong>{codeSentStaff.name}</strong>.
            </p>
            <p>
              The previous code no longer works. They can now sign in on the shared sign-in form
              using their email, password, and the new staff code from the email.
            </p>
            {codeSentStaff.message && <p className="staff-code-note">{codeSentStaff.message}</p>}
          </div>
        </RentifyModal>
      )}

    </div>
  )
}