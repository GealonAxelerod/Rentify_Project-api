import './PasswordStrengthIndicator.css'

export function getPasswordStrength(password) {
  if (!password) return null
  let score = 0
  if (password.length >= 6) score += 1
  if (password.length >= 8) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^a-zA-Z0-9]/.test(password)) score += 1

  if (password.length < 6 || score <= 1) {
    return { level: 'weak', label: 'Weak', segments: 1 }
  }
  if (score <= 3) {
    return { level: 'moderate', label: 'Moderate', segments: 2 }
  }
  return { level: 'high', label: 'High', segments: 3 }
}

export default function PasswordStrengthIndicator({ password }) {
  const strength = getPasswordStrength(password)
  if (!strength) return null

  return (
    <div className={`psi-root psi-${strength.level}`} aria-live="polite">
      <div className="psi-bars" aria-hidden="true">
        {[1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={`psi-bar${idx <= strength.segments ? ' psi-bar-active' : ''}`}
          />
        ))}
      </div>
      <span className="psi-label">Password strength: <strong>{strength.label}</strong></span>
    </div>
  )
}
