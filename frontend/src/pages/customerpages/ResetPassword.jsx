import { useEffect, useState } from 'react'
import PasswordStrengthIndicator from '../../components/PasswordStrengthIndicator'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../../components/AuthLayout'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

function readResetSession() {
  try {
    const raw = sessionStorage.getItem('rentify_reset_session')
    const session = raw ? JSON.parse(raw) : null
    if (session && session.email && session.code) return session
  } catch { /* storage unavailable */ }
  return null
}

export default function ResetPassword() {
  const navigate = useNavigate()
  const [session] = useState(readResetSession)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(session ? '' : 'This code has expired. Request a new one.')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (message) {
      try {
        sessionStorage.removeItem('rentify_reset_session')
      } catch { /* storage unavailable */ }
    }
  }, [message])

  const passwordMismatch = newPassword && confirmPassword !== newPassword

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!session || passwordMismatch) return
    setIsSubmitting(true)
    try {
      const response = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: session.email,
          code: session.code,
          newPassword,
          confirmPassword,
        }),
      })
      if (!response.ok) throw new Error(await getApiErrorMessage(response, 'Unable to reset your password.'))
      const data = await response.json().catch(() => ({}))
      const statusMessage = data.message || 'Password reset successfully. You can now log in.'
      try {
        sessionStorage.removeItem('rentify_reset_session')
      } catch { /* storage unavailable */ }
      setMessage(statusMessage)
      setNewPassword('')
      setConfirmPassword('')
      navigate('/login', {
        replace: true,
        state: { message: statusMessage, email: session.email },
      })
    } catch (requestError) {
      setError(requestError.message || 'Unable to reset your password. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const inputDisabled = Boolean(message)

  return (
    <AuthLayout
      title="Choose a new password"
      description="Use at least 6 characters. Your code can only be used once."
      footer={<>Back to <Link to="/login">sign in</Link></>}
    >
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="new-password">New password</label>
          <div className="auth-input-wrap">
            <LockKeyhole aria-hidden="true" />
            <input
              className="auth-input"
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={6}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              disabled={inputDisabled}
            />
            <button
              className="auth-password-toggle"
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword(visible => !visible)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <PasswordStrengthIndicator password={newPassword} />
        </div>
        <div className="auth-field">
          <label htmlFor="confirm-password">Confirm new password</label>
          <div className="auth-input-wrap">
            <LockKeyhole aria-hidden="true" />
            <input
              className="auth-input"
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={6}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              disabled={inputDisabled}
            />
          </div>
        </div>
        {passwordMismatch && <div className="auth-error" role="alert">Passwords do not match.</div>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && (
          <div className="auth-success" role="status">
            {message}
            <br />
            <Link to="/login">Sign in</Link>
          </div>
        )}
        <button className="auth-submit" type="submit" disabled={isSubmitting || !session || inputDisabled || Boolean(passwordMismatch)}>
          {isSubmitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </AuthLayout>
  )
}
