import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Clock,
  CheckCircle2,
  XCircle,
  Users,
  RefreshCw,
  Mail,
  KeyRound,
  SendHorizonal,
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

function initials(name) {
  return (name || '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
}

// Map application status → the rr-* badge/tab keys defined in AdminRentalRequests.css
const STATUS_TABS = [
  { key: 'pending',  label: 'Pending',  color: 'orange', badge: 'pending'  },
  { key: 'approved', label: 'Approved', color: 'green',  badge: 'accepted' },
  { key: 'rejected', label: 'Rejected', color: 'red',    badge: 'declined' },
]

export default function AdminStaffApplications() {
  const { addNotification } = useApp()
  const { admin } = useAdmin()
  const [applications, setApplications] = useState([])
  const [loading, setLoading]           = useState(true)
  const [activeTab, setActiveTab]       = useState('pending')
  const [updating, setUpdating]         = useState(null)
  const [error, setError]              = useState('')
  const [codeSentApplication, setCodeSentApplication] = useState(null)

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/staff-applications')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load staff applications'))
      const rows = await res.json()
      // Normalize backend entity fields to the shape the card renders.
      setApplications((Array.isArray(rows) ? rows : []).map(row => ({
        id:         row.applicationId,
        name:       row.applicantFullName,
        email:      row.applicantEmail,
        status:     (row.status || 'pending').toLowerCase(),
        createdAt:  row.createdAt,
        reviewedAt: row.reviewedAt,
      })))
    } catch (err) {
      setError(err.message || 'Could not load staff applications')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadApplications() }, [loadApplications])

  const counts = useMemo(() => ({
    pending:  applications.filter(a => a.status === 'pending').length,
    approved: applications.filter(a => a.status === 'approved').length,
    rejected: applications.filter(a => a.status === 'rejected').length,
  }), [applications])

  const visible = applications.filter(a => a.status === activeTab)
  const activeTabDef = STATUS_TABS.find(tab => tab.key === activeTab)

  async function reviewApplication(application, decision) {
    if (!admin?.id) {
      setError('Sign in as an admin to review applications.')
      return
    }
    setUpdating(application.id)
    setError('')
    try {
      const csrf = await apiFetch('/api/auth/csrf')
      const { token } = await csrf.json()
      const res = await apiFetch(`/api/admin/staff-applications/${encodeURIComponent(application.id)}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify({ Decision: decision, AdminUserId: admin.id }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Unable to update this application'))
      const data = await res.json()
      await loadApplications()
      if (decision === 'approved') {
        setCodeSentApplication({ email: application.email, name: application.name, message: data.message || '' })
      } else {
        addNotification({
          type: 'staff_application_rejected',
          customerId: application.email,
          title: 'Staff application rejected',
          message: `The staff application from ${application.name} (${application.email}) was rejected.`,
        })
      }
    } catch (err) {
      setError(err.message || 'Unable to update this application')
    } finally {
      setUpdating(null)
    }
  }

  async function reissueCode(application) {
    setUpdating(application.id)
    setError('')
    try {
      const csrf = await apiFetch('/api/auth/csrf')
      const { token } = await csrf.json()
      const res = await apiFetch(`/api/admin/staff-applications/${encodeURIComponent(application.id)}/reissue-code`, {
        method: 'POST',
        headers: { 'X-CSRF-TOKEN': token },
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Unable to reissue staff code'))
      const data = await res.json()
      setCodeSentApplication({ email: application.email, name: application.name, message: data.message || '' })
    } catch (err) {
      setError(err.message || 'Unable to reissue staff code')
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="rr-root">

      {/* Page Header */}
      <div className="rr-page-header">
        <div>
          <h1 className="rr-page-title">Applications</h1>
          <p className="rr-page-subtitle">Review and manage staff account applications from the shared sign-up form.</p>
        </div>
        <div className="rr-header-controls">
          <button className="rr-filter-btn" onClick={loadApplications}>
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
          <div><p className="rr-sc-label">Approved</p><p className="rr-sc-value">{counts.approved}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-declined">
          <span className="rr-sc-icon"><XCircle size={20} /></span>
          <div><p className="rr-sc-label">Rejected</p><p className="rr-sc-value">{counts.rejected}</p></div>
        </div>
        <div className="rr-summary-card rr-sc-total">
          <span className="rr-sc-icon"><Users size={20} /></span>
          <div><p className="rr-sc-label">Total Applications</p><p className="rr-sc-value">{applications.length}</p></div>
        </div>
      </div>

      {/* Main Card */}
      <div className="rr-main-card">
        <div className="rr-card-header">
          <div>
            <h2 className="rr-card-title">Staff Applications</h2>
            <p className="rr-card-subtitle">Approve to create the staff account and email its code, or reject the application.</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="rr-tabs-bar">
          {STATUS_TABS.map(tab => (
            <button
              key={tab.key}
              className={`rr-tab ${activeTab === tab.key ? 'rr-tab-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
              data-color={tab.color}
            >
              {tab.label}
              <span className={`rr-tab-count rr-tc-${tab.color}`}>{counts[tab.key]}</span>
            </button>
          ))}
        </div>

        {loading && <div className="rr-empty" style={{ padding: '40px 0' }}><RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} /></div>}

        {error && <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{error}</div>}

        <div className="rr-list">
          {!loading && visible.length === 0 ? (
            <div className="rr-empty">
              <CheckCircle2 size={36} color="#CBD5E1" />
              <p>No {activeTabDef ? activeTabDef.label.toLowerCase() : ''} applications</p>
            </div>
          ) : visible.map(application => (
            <article className="rr-request-card" key={application.id}>

              {/* Top row: Name | Status */}
              <div className="rr-item-top">
                <div className="rr-customer">
                  <span className="rr-avatar" style={{ background: '#6366F1' }}>
                    {initials(application.name)}
                  </span>
                  <div className="rr-customer-info">
                    <p className="rr-customer-name">{application.name}</p>
                    <p className="rr-item-name">{application.email}</p>
                  </div>
                </div>
                <div className="rr-meta-right">
                  <span className="rr-time-ago">Reviewed {formatDate(application.reviewedAt) || '—'}</span>
                  <span className={`rr-status-badge rr-status-${activeTabDef.badge}`}>
                    {activeTabDef.label}
                  </span>
                </div>
              </div>

              {/* Chips */}
              <div className="rr-chips">
                <span className="rr-chip rr-chip-blue">
                  <Mail size={12} />
                  {application.email}
                </span>
                {application.status === 'approved' && (
                  <span className="rr-chip rr-chip-blue">
                    <KeyRound size={12} />
                    Code emailed
                  </span>
                )}
              </div>

              {/* Actions */}
              {application.status === 'pending' && (
                <div className="rr-actions">
                  <button className="rr-btn-decline" disabled={updating === application.id}
                    onClick={() => reviewApplication(application, 'rejected')}>
                    <XCircle size={14} />
                    {updating === application.id ? 'Updating…' : 'Reject'}
                  </button>
                  <button className="rr-btn-approve" disabled={updating === application.id}
                    onClick={() => reviewApplication(application, 'approved')}>
                    <CheckCircle2 size={14} />
                    {updating === application.id ? 'Updating…' : 'Approve'}
                  </button>
                </div>
              )}
              {application.status === 'approved' && (
                <div className="rr-actions">
                  <span className="rr-accepted-note">
                    <CheckCircle2 size={14} color="#059669" /> Staff account created — code emailed to applicant
                  </span>
                  <button
                    className="rr-filter-btn"
                    disabled={updating === application.id}
                    onClick={() => reissueCode(application)}
                    style={{ fontSize: '0.8rem', padding: '4px 10px' }}
                  >
                    <SendHorizonal size={13} />
                    {updating === application.id ? 'Sending…' : 'Re-send email'}
                  </button>
                </div>
              )}
              {application.status === 'rejected' && (
                <div className="rr-actions">
                  <span className="rr-declined-note">
                    <XCircle size={14} color="#DC2626" /> Application rejected
                  </span>
                </div>
              )}

            </article>
          ))}
        </div>
      </div>

      {/* "Staff Code Sent!" confirmation after approving */}
      {codeSentApplication && (
        <RentifyModal
          title="Staff Account Created!"
          subtitle="Approval complete"
          icon={SendHorizonal}
          onClose={() => setCodeSentApplication(null)}
          closeLabel="Close approval confirmation"
        >
          <div className="rr-app-code-panel">
            <p>
              The staff account for <strong>{codeSentApplication.name}</strong> was created and
              its staff code was emailed to <strong>{codeSentApplication.email}</strong>.
            </p>
            <p>
              They can now sign in on the shared sign-in form using their email, password, and
              the staff code from the email.
            </p>
            {codeSentApplication.message && <p className="staff-code-note">{codeSentApplication.message}</p>}
          </div>
        </RentifyModal>
      )}

    </div>
  )
}
