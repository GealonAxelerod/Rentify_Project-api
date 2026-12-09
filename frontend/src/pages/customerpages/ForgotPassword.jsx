import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Mail } from 'lucide-react'
import AuthLayout from '../../components/AuthLayout'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

export default function ForgotPassword() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState((searchParams.get('email') || '').trim())
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const trimmedEmail = email.trim()
    setIsSubmitting(true)
    try {
      const response = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      })
      if (!response.ok) throw new Error(await getApiErrorMessage(response, 'Unable to request a password reset.'))
      const data = await response.json().catch(() => ({}))
      const statusMessage = data.message || 'If that email exists, a reset code has been sent.'
      setMessage(statusMessage)
      navigate(`/verify-reset-code?email=${encodeURIComponent(trimmedEmail)}`, {
        state: { message: statusMessage },
      })
    } catch (requestError) {
      setError(requestError.message || 'Unable to request a password reset. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email address on your account and we’ll send a 6-digit code if it matches."
      footer={<>Remembered your password? <Link to="/login">Sign in</Link></>}
    >
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="recovery-email">Email address</label>
          <div className="auth-input-wrap">
            <Mail aria-hidden="true" />
            <input
              className="auth-input"
              id="recovery-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && <div className="auth-success" role="status">{message}</div>}
        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send reset code'}
        </button>
      </form>
    </AuthLayout>
  )
}
