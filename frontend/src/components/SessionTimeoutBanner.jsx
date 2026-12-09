import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, LogOut } from 'lucide-react'

const WARN_THRESHOLD_MS = 5 * 60 * 1000 // 5 minutes before JWT expiry

export default function SessionTimeoutBanner() {
  const navigate = useNavigate()
  const [minutesLeft, setMinutesLeft] = useState(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    function checkExpiry() {
      const expiryStr = localStorage.getItem('rentify_token_expiry') || sessionStorage.getItem('rentify_token_expiry')
      const token = localStorage.getItem('rentify_access_token') || sessionStorage.getItem('rentify_access_token')
      if (!expiryStr || !token) {
        setMinutesLeft(null)
        return
      }
      const remaining = new Date(expiryStr).getTime() - Date.now()
      if (remaining > 0 && remaining <= WARN_THRESHOLD_MS) {
        setMinutesLeft(Math.max(1, Math.ceil(remaining / 60000)))
      } else {
        setMinutesLeft(null)
        setDismissed(false)
      }
    }

    checkExpiry()
    const timer = setInterval(checkExpiry, 30000)
    return () => clearInterval(timer)
  }, [])

  if (minutesLeft === null || dismissed) return null

  return (
    <div
      role="alert"
      aria-live="assertive"
      style={{
        position: 'fixed',
        bottom: 20,
        left: 20,
        zIndex: 9999,
        background: 'var(--surface, #fff)',
        border: '1px solid #F59E0B',
        borderRadius: 12,
        padding: '12px 16px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        maxWidth: 420,
      }}
    >
      <Clock size={18} color="#D97706" aria-hidden="true" />
      <div style={{ flex: 1, fontSize: 13 }}>
        <strong style={{ display: 'block', color: 'var(--ink-1, #111)' }}>
          Session expiring in ~{minutesLeft} min
        </strong>
        <span style={{ color: 'var(--ink-3, #555)' }}>
          Save your work or sign in again to continue.
        </span>
      </div>
      <button
        type="button"
        onClick={() => navigate('/login')}
        style={{
          padding: '6px 10px',
          borderRadius: 8,
          border: '1px solid #D97706',
          background: '#FEF3C7',
          color: '#92400E',
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        <LogOut size={13} /> Re-login
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss session warning"
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontSize: 16,
          color: 'var(--ink-4, #777)',
        }}
      >
        ×
      </button>
    </div>
  )
}
