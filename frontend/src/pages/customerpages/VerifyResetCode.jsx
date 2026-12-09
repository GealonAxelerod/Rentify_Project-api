import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, Mail } from 'lucide-react'
import AuthLayout from '../../components/AuthLayout'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

export default function VerifyResetCode() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState((searchParams.get('email') || '').trim())
  const [code, setCode] = useState('')
  const [message, setMessage] = useState(location.state?.message || '')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // The verified code + email are carried to step 3 in sessionStorage so
  // the reset-password page knows which OTP to submit.
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setIsSubmitting(true)
    try {
      const response = await apiFetch('/api/auth/verify-reset-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      })
      if (!response.ok) throw new Error(await getApiErrorMessage(response, 'Invalid or expired code.'))
      const data = await response.json().catch(() => ({}))
      setMessage(data.message)
      try {
        sessionStorage.setItem('rentify_reset_session', JSON.stringify({ email: email.trim(), code: code.trim() }))
      } catch { /* storage unavailable */ }
      navigate('/reset-password')
    } catch (requestError) {
      setError(requestError.message || 'Invalid or expired code. Request a new one.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Enter your reset code"
      description="We sent a 6-digit code to your email. It expires in 15 minutes."
      footer={<>Not receiving it? <Link to={email.trim() ? `/forgot-password?email=${encodeURIComponent(email.trim())}` : '/forgot-password'}>Request a new code</Link></>}
    >
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="reset-email">Email address</label>
          <div className="auth-input-wrap">
            <Mail aria-hidden="true" />
            <input
              className="auth-input"
              id="reset-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="reset-code">6-digit code</label>
          <div className="auth-input-wrap">
            <KeyRound aria-hidden="true" />
            <input
              className="auth-input"
              id="reset-code"
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="123456"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </div>
        </div>
        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && <div className="auth-success" role="status">{message}</div>}
        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Verifying…' : 'Verify code'}
        </button>
      </form>
    </AuthLayout>
  )
}
