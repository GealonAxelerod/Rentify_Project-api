import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Clock,
  CheckCircle2,
  XCircle,
  Users,
  RefreshCw,
  Mail,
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
const STATUS_META = {
  pending:  { label: 'Pending',  color: 'orange', badge: 'pending',  border: '#F59E0B' },
  approved: { label: 'Approved', color: 'green',  badge: 'accepted', border: '#10B981' },
  rejected: { label: 'Rejected', color: 'red',    badge: 'declined', border: '#EF4444' },
}

const STATUS_TABS = [
  { key: 'all',      label: 'All',      color: 'blue',   badge: 'all'      },
  { key: 'pending',  label: 'Pending',  color: 'orange', badge: 'pending'  },
  { key: 'approved', label: 'Approved', color: 'green',  badge: 'accepted' },
  { key: 'rejected', label: 'Rejected', color: 'red',    badge: 'declined' },
]

export default function AdminStaffApplications() {
  const { addNotification } = useApp()
  const { admin } = useAdmin()
  const [applications, setApplications] = useState([])
  const [loading, setLoading]           = useState(true)
  const [activeTab, setActiveTab]       = useState('all')
  const [updating, setUpdating]         = useState(null)
  const [error, setError]              = useState('')
  const [approvedApplication, setApprovedApplication] = useState(null)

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
    all:      applications.length,
    pending:  applications.filter(a => a.status === 'pending').length,
    approved: applications.filter(a => a.status === 'approved').length,
    rejected: applications.filter(a => a.status === 'rejected').length,
  }), [applications])

  const visible = useMemo(() => {
    if (activeTab === 'all') {
      const order = { pending: 0, approved: 1, rejected: 2 }
      return [...applications].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || b.id - a.id)
    }
    return applications.filter(a => a.status === activeTab)
  }, [applications, activeTab])
  const activeTabDef = STATUS_TABS.find(tab => tab.key === activeTab)
  const reviewedCount = counts.approved + counts.rejected
  const completionPct = applications.length > 0 ? Math.round((reviewedCount / applications.length) * 100) : 0

  async function reviewApplication(application, decision) {
    if (!admin?.id) {
      setError('Sign in as an admin to review applications.')
      return
    }
    setUpdating(application.id)
    setError('')
    try {
      const res = await apiFetch(`/api/admin/staff-applications/${encodeURIComponent(application.id)}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Decision: decision, AdminUserId: admin.id }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Unable to update this application'))
      await res.json()
      await loadApplications()
      if (decision === 'approved') {
        setApprovedApplication({ email: application.email, name: application.name })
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
            <p className="rr-card-subtitle">Approve to create the staff account instantly, or reject the application.</p>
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

        {/* Overall Process Bar (visible in All view) */}
        {activeTab === 'all' && applications.length > 0 && (
          <div className="rr-process-overview">
            <div className="rr-process-header">
              <span>Overall Application Process</span>
              <strong>{reviewedCount} of {applications.length} reviewed ({completionPct}%)</strong>
            </div>
            <div className="rr-process-bar" aria-label="Overall application process progress">
              {counts.approved > 0 && (
                <div
                  className="rr-process-seg approved"
                  style={{ width: `${(counts.approved / applications.length) * 100}%` }}
                  title={`Approved: ${counts.approved}`}
                />
              )}
              {counts.rejected > 0 && (
                <div
                  className="rr-process-seg rejected"
                  style={{ width: `${(counts.rejected / applications.length) * 100}%` }}
                  title={`Rejected: ${counts.rejected}`}
                />
              )}
              {counts.pending > 0 && (
                <div
                  className="rr-process-seg pending"
                  style={{ width: `${(counts.pending / applications.length) * 100}%` }}
                  title={`Pending: ${counts.pending}`}
                />
              )}
            </div>
            <div className="rr-process-legend">
              <span><i className="dot pending" /> Pending Review ({counts.pending})</span>
              <span><i className="dot approved" /> Approved &amp; Staff Created ({counts.approved})</span>
              <span><i className="dot rejected" /> Rejected ({counts.rejected})</span>
            </div>
          </div>
        )}

        {loading && <div className="rr-empty" style={{ padding: '40px 0' }}><RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} /></div>}

        {error && <div className="auth-error" style={{ margin: '12px 20px' }} role="alert">{error}</div>}

        <div className="rr-list">
          {!loading && visible.length === 0 ? (
            <div className="rr-empty">
              <CheckCircle2 size={36} color="#CBD5E1" />
              <p>No {activeTab === 'all' ? '' : (activeTabDef ? activeTabDef.label.toLowerCase() + ' ' : '')}applications</p>
            </div>
          ) : visible.map(application => {
            const statusMeta = STATUS_META[application.status] || STATUS_META.pending
            return (
            <article className="rr-request-card" key={application.id} style={{ borderLeftColor: statusMeta.border }}>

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
                  <span className="rr-time-ago">
                    {application.reviewedAt ? `Reviewed ${formatDate(application.reviewedAt)}` : `Applied ${formatDate(application.createdAt) || '—'}`}
                  </span>
                  <span className={`rr-status-badge rr-status-${statusMeta.badge}`}>
                    {statusMeta.label}
                  </span>
                </div>
              </div>

              {/* Process steps */}
              <div className="rr-app-steps">
                <span className="rr-app-step done">1. Submitted</span>
                <span className="rr-app-step-sep">→</span>
                <span className={`rr-app-step ${application.status === 'pending' ? 'current' : 'done'}`}>
                  2. Admin Review
                </span>
                <span className="rr-app-step-sep">→</span>
                <span className={`rr-app-step ${application.status === 'approved' ? 'done' : application.status === 'rejected' ? 'rejected' : ''}`}>
                  3. {application.status === 'approved' ? 'Staff Account Created' : application.status === 'rejected' ? 'Rejected' : 'Decision'}
                </span>
              </div>

              {/* Chips */}
              <div className="rr-chips">
                <span className="rr-chip rr-chip-blue">
                  <Mail size={12} />
                  {application.email}
                </span>
                {application.status === 'approved' && (
                  <span className="rr-chip rr-chip-green">
                    <CheckCircle2 size={12} />
                    Account active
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
                    <CheckCircle2 size={14} color="#059669" /> Staff account created — applicant can now sign in
                  </span>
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
            )
          })}
        </div>
      </div>

      {/* Approval confirmation modal */}
      {approvedApplication && (
        <RentifyModal
          title="Staff Account Created!"
          subtitle="Approval complete"
          icon={CheckCircle2}
          onClose={() => setApprovedApplication(null)}
          closeLabel="Close approval confirmation"
        >
          <div className="rr-app-code-panel">
            <p>
              The staff account for <strong>{approvedApplication.name}</strong> has been created.
            </p>
            <p>
              They can now sign in directly at <strong>{approvedApplication.email}</strong> using their
              email and password — no code needed.
            </p>
          </div>
        </RentifyModal>
      )}

    </div>
  )
}
