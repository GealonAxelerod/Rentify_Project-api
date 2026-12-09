import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ShieldCheck,
  Mail,
  User,
  BadgeCheck,
  KeyRound,
  Calendar,
  Pencil,
  Check,
  X,
} from 'lucide-react'
import { useAdmin } from '../../contexts/AdminContext'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import './AdminProfile.css'

export default function AdminProfile() {
  const { admin, updateAdminProfile } = useAdmin()
  const navigate = useNavigate()

  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (admin) {
      setName(admin.name || '')
      setEmail(admin.email || '')
    }
  }, [admin])

  if (!admin) return null

  const avatarText = admin.avatar || (admin.name || 'AD').slice(0, 2).toUpperCase()
  const joined = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  function startEdit() {
    setName(admin.name || '')
    setEmail(admin.email || '')
    setError('')
    setSuccess('')
    setEditing(true)
  }

  function cancelEdit() {
    setName(admin.name || '')
    setEmail(admin.email || '')
    setError('')
    setEditing(false)
  }

  async function handleSave(e) {
    e.preventDefault()
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    if (!trimmedName) {
      setError('Full name is required.')
      return
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          username: trimmedName,
          email: trimmedEmail,
        }),
      })
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, 'Could not update profile'))
      }
      updateAdminProfile({ name: trimmedName, email: trimmedEmail })
      setSuccess('Admin profile updated successfully.')
      setEditing(false)
    } catch (err) {
      setError(err.message || 'Could not update profile')
    } finally {
      setSaving(false)
    }
  }

  const readOnlyFields = [
    { label: 'Admin ID', value: admin.id, Icon: KeyRound },
    { label: 'Role', value: admin.role === 'admin' ? 'Administrator' : admin.role, Icon: ShieldCheck },
    { label: 'Account status', value: 'Active', Icon: BadgeCheck },
    { label: 'Member since', value: joined, Icon: Calendar },
  ]

  return (
    <div className="ap-root">
      <div className="ap-container">
        <div className="ap-header">
          <div>
            <h1 className="ap-title">Admin Profile</h1>
            <p className="ap-subtitle">Your account credentials and details.</p>
          </div>
          <button className="ap-back-btn" type="button" onClick={() => navigate('/admin')}>
            <ArrowLeft size={16} /> Back to Dashboard
          </button>
        </div>

        <div className="ap-card">
          {/* ── Profile identity ── */}
          <div className="ap-identity">
            <div className="ap-identity-left">
              <div className="ap-avatar">{avatarText}</div>
              <div className="ap-identity-meta">
                <h2 className="ap-name">{admin.name}</h2>
                <p className="ap-email">{admin.email}</p>
                <span className="ap-role-badge">
                  <ShieldCheck size={13} /> Administrator
                </span>
              </div>
            </div>
            {!editing && (
              <button type="button" className="ap-edit-btn" onClick={startEdit}>
                <Pencil size={14} /> Edit Profile
              </button>
            )}
          </div>

          <div className="ap-divider" />

          {error && <div className="ap-alert ap-alert-error" role="alert">{error}</div>}
          {success && <div className="ap-alert ap-alert-success" role="status">{success}</div>}

          {/* ── Credential fields (editable form) ── */}
          <form onSubmit={handleSave}>
            <div className="ap-fields">
              <div className="ap-field">
                <span className="ap-field-icon"><User size={16} /></span>
                <div className="ap-field-body">
                  <label className="ap-field-label" htmlFor="ap-name-input">Full name</label>
                  {editing ? (
                    <input
                      id="ap-name-input"
                      type="text"
                      className="ap-input"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="Enter admin name"
                      disabled={saving}
                    />
                  ) : (
                    <span className="ap-field-value">{admin.name}</span>
                  )}
                </div>
              </div>

              <div className="ap-field">
                <span className="ap-field-icon"><Mail size={16} /></span>
                <div className="ap-field-body">
                  <label className="ap-field-label" htmlFor="ap-email-input">Email address</label>
                  {editing ? (
                    <input
                      id="ap-email-input"
                      type="email"
                      className="ap-input"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="Enter email address"
                      disabled={saving}
                    />
                  ) : (
                    <span className="ap-field-value">{admin.email}</span>
                  )}
                </div>
              </div>

              {readOnlyFields.map(({ label, value, Icon }) => (
                <div className="ap-field" key={label}>
                  <span className="ap-field-icon"><Icon size={16} /></span>
                  <div className="ap-field-body">
                    <span className="ap-field-label">{label}</span>
                    <span className="ap-field-value">{value}</span>
                  </div>
                </div>
              ))}
            </div>

            {editing && (
              <div className="ap-actions">
                <button type="button" className="ap-btn-secondary" onClick={cancelEdit} disabled={saving}>
                  <X size={15} /> Cancel
                </button>
                <button type="submit" className="ap-btn-primary" disabled={saving}>
                  <Check size={15} /> {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
