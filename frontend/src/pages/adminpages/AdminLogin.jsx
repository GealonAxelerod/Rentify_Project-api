import { useState } from 'react'
import PasswordStrengthIndicator from '../../components/PasswordStrengthIndicator'
import { Eye, EyeOff, LockKeyhole, LogIn, Mail } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useAdmin } from '../../contexts/AdminContext'
import AuthLayout from '../../components/AuthLayout'

export default function AdminLogin() {
  const { isAdmin, adminLogin } = useAdmin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Already signed in as admin? Go straight to the admin area.
  if (isAdmin) return <Navigate to="/admin" replace />

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      await adminLogin({ email, password })
      // On success, isAdmin becomes true and the redirect above runs.
    } catch (submitError) {
      setError(submitError.message || 'Unable to sign in. Please try again.')
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      variant="register"
      title="Admin Sign In"
      description="Sign in to manage users, listings, and bookings."
      footer={<Link to="/">← Back to Rentify</Link>}
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="admin-email">Admin email</label>
          <div className="auth-input-wrap">
            <Mail aria-hidden="true" />
            <input
              className="auth-input"
              id="admin-email"
              type="email"
              autoComplete="username"
              placeholder="admin@example.com"
              value={email}
              onChange={(event) => { setEmail(event.target.value); setError('') }}
              required
            />
          </div>
        </div>

        <div className="auth-field">
          <label htmlFor="admin-password">Password</label>
          <div className="auth-input-wrap">
            <LockKeyhole aria-hidden="true" />
            <input
              className="auth-input"
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => { setPassword(event.target.value); setError('') }}
              required
            />
            <button
              className="auth-password-toggle"
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <PasswordStrengthIndicator password={password} />
        </div>

        {error && <div className="auth-error" role="alert">{error}</div>}

        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          <LogIn size={17} aria-hidden="true" />
          {isSubmitting ? 'Signing in…' : 'Sign in as admin'}
        </button>
      </form>
    </AuthLayout>
  )
}