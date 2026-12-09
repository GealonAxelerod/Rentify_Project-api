import { useEffect, useId, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { LogOut, Shield, ShieldCheck, User, X } from 'lucide-react'
import './LogoutConfirmationModal.css'

const ROLE_META = {
  admin: {
    label: 'Admin',
    Icon: ShieldCheck,
    description: 'You will need to sign in again to access the Admin workspace.',
    badgeClass: 'is-admin',
  },
  staff: {
    label: 'Staff',
    Icon: Shield,
    description: 'You will need to sign in again to access the Staff workspace.',
    badgeClass: 'is-staff',
  },
  customer: {
    label: 'Customer',
    Icon: User,
    description: 'You will need to sign in again to access your Rentify account.',
    badgeClass: 'is-customer',
  },
}

function normalizeRole(role) {
  const key = String(role || 'customer').trim().toLowerCase()
  if (key === 'admin') return ROLE_META.admin
  if (key === 'staff') return ROLE_META.staff
  return ROLE_META.customer
}

function isImageAvatar(avatar) {
  return typeof avatar === 'string' && /^(https?:\/\/|data:image\/|\/)/i.test(avatar.trim())
}

function getInitials(name, email, fallback) {
  const source = (name || email || fallback || 'U').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export default function LogoutConfirmationModal({
  open,
  onClose,
  onConfirm,
  role = 'Customer',
  userName = '',
  userEmail = '',
  userAvatar = '',
  returnFocusRef = null,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const modalRef = useRef(null)
  const cancelRef = useRef(null)
  const wasOpenRef = useRef(false)
  const titleId = useId()
  const descriptionId = useId()

  const roleMeta = normalizeRole(role)
  const RoleIcon = roleMeta.Icon
  const displayName = userName?.trim() || `${roleMeta.label} Account`
  const displayEmail = userEmail?.trim() || ''
  const avatarText = !isImageAvatar(userAvatar) && userAvatar?.trim()
    ? userAvatar.trim().slice(0, 2).toUpperCase()
    : getInitials(userName, userEmail, roleMeta.label)

  useEffect(() => {
    if (!open) {
      setIsSubmitting(false)
      if (wasOpenRef.current) {
        wasOpenRef.current = false
        requestAnimationFrame(() => returnFocusRef?.current?.focus())
      }
      return undefined
    }

    wasOpenRef.current = true
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => cancelRef.current?.focus())

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!isSubmitting) {
          event.preventDefault()
          onClose()
        }
        return
      }

      if (event.key === 'Tab') {
        const focusable = modalRef.current?.querySelectorAll('button:not(:disabled)')
        if (!focusable?.length) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, isSubmitting, onClose, returnFocusRef])

  if (!open) return null

  const handleConfirm = async () => {
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      await onConfirm()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="logout-modal-overlay"
      role="presentation"
      onClick={() => {
        if (!isSubmitting) onClose()
      }}
    >
      <section
        ref={modalRef}
        className="logout-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="logout-modal-close"
          type="button"
          aria-label="Close sign out confirmation"
          disabled={isSubmitting}
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="logout-modal-icon" aria-hidden="true">
          <LogOut size={22} />
        </div>

        <h2 id={titleId} className="logout-modal-title">
          Sign out of your account?
        </h2>

        <div className="logout-modal-account">
          <div className="logout-modal-avatar" aria-hidden="true">
            {isImageAvatar(userAvatar) ? (
              <img src={userAvatar} alt="" />
            ) : (
              <span>{avatarText}</span>
            )}
          </div>
          <div className="logout-modal-account-info">
            <div className="logout-modal-account-top">
              <span className="logout-modal-account-name">{displayName}</span>
              <span className={`logout-modal-role-badge ${roleMeta.badgeClass}`}>
                <RoleIcon size={12} aria-hidden="true" />
                {roleMeta.label}
              </span>
            </div>
            {displayEmail && (
              <span className="logout-modal-account-email">{displayEmail}</span>
            )}
          </div>
        </div>

        <p id={descriptionId} className="logout-modal-description">
          {roleMeta.description}
        </p>

        <div className="logout-modal-actions">
          <button
            ref={cancelRef}
            className="logout-modal-cancel"
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="logout-modal-confirm"
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>{isSubmitting ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      </section>
    </div>
  )
}

LogoutConfirmationModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  role: PropTypes.string,
  userName: PropTypes.string,
  userEmail: PropTypes.string,
  userAvatar: PropTypes.string,
  returnFocusRef: PropTypes.shape({ current: PropTypes.any }),
}
