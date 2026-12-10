import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ShieldCheck,
  Mail,
  User,
  BadgeCheck,
  Calendar,
} from 'lucide-react'
import { useApp } from '../../contexts/AppContext'
import '../adminpages/AdminProfile.css'

export default function StaffProfile() {
  const { user } = useApp()
  const navigate = useNavigate()

  if (!user) return null

  const joined = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const fields = [
    { label: 'Email address', value: user.email || '—', Icon: Mail },
    { label: 'Full name', value: user.name || '—', Icon: User },
    { label: 'Role', value: 'Staff', Icon: ShieldCheck },
    { label: 'Account status', value: 'Active', Icon: BadgeCheck },
    { label: 'Member since', value: joined, Icon: Calendar },
  ]

  const displayName = user?.name || 'Staff'
  const avatar = user?.avatar || displayName.slice(0, 2).toUpperCase()

  return (
    <div className="ap-root">
      <div className="ap-container">
        <div className="ap-header">
          <div>
            <h1 className="ap-title">Staff Profile</h1>
            <p className="ap-subtitle">Your account credentials and details.</p>
          </div>
          <button className="ap-back-btn" onClick={() => navigate('/staff')}>
            <ArrowLeft size={16} /> Back to Dashboard
          </button>
        </div>

        <div className="ap-card">
          {/* ── Profile identity ── */}
          <div className="ap-identity">
            <div className="ap-identity-left">
              <div className="ap-avatar">{avatar}</div>
              <div className="ap-identity-meta">
                <h2 className="ap-name">{displayName}</h2>
                <p className="ap-email">{user.email}</p>
                <span className="ap-role-badge">
                  <ShieldCheck size={13} /> Staff
                </span>
              </div>
            </div>
          </div>

          <div className="ap-divider" />

          {/* ── Credential fields ── */}
          <div className="ap-fields">
            {fields.map(({ label, value, Icon }) => (
              <div className="ap-field" key={label}>
                <span className="ap-field-icon"><Icon size={16} /></span>
                <div className="ap-field-body">
                  <span className="ap-field-label">{label}</span>
                  <span className="ap-field-value">{value}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
