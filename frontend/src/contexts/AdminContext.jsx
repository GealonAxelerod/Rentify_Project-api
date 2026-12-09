import { createContext, useContext, useState, useEffect } from 'react'
import PropTypes from 'prop-types'
import { apiFetch, isDemoMode } from '../lib/api'

const AdminContext = createContext(null)

const STORAGE_KEY = 'rentify_admin_session'

function readSavedAdmin() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

export function AdminProvider({ children }) {
  const [admin, setAdmin] = useState(readSavedAdmin)

  // If the token was wiped by a 401 (in api.js) but AdminContext still thinks
  // we're logged in, detect the mismatch and log out automatically.
  useEffect(() => {
    if (!admin) return
    const token = sessionStorage.getItem('rentify_access_token')
    if (!token) {
      // Token gone — session expired or was cleared. Log out cleanly.
      sessionStorage.removeItem(STORAGE_KEY)
      setAdmin(null)
    }
  }, [admin])

  const signAdminIn = (profile) => {
    const safeName = profile.name || 'Admin'
    const safeAdmin = {
      id: profile.id,
      name: safeName,
      email: profile.email,
      role: profile.role,
      avatar: profile.avatar || safeName.slice(0, 2).toUpperCase(),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(safeAdmin))
    setAdmin(safeAdmin)
  }

  const updateAdminProfile = (updates) => {
    setAdmin(prev => {
      if (!prev) return prev
      const nextName = updates.name !== undefined ? updates.name : prev.name
      const next = {
        ...prev,
        ...updates,
        name: nextName,
        avatar: (nextName || 'AD').slice(0, 2).toUpperCase(),
      }
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const adminLogin = async ({ email, password }) => {
    const response = await apiFetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    let data = {}
    try { data = await response.json() } catch { /* empty body */ }

    if (!response.ok) throw new Error(data.error || data.message || 'Unauthorized')

    let adminUser
    if (isDemoMode) {
      adminUser = data.Admin ?? data.admin
    } else {
      const meResponse = await apiFetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${data.token}` },
      })
      if (!meResponse.ok) throw new Error(data.error || data.message || 'Unauthorized')
      const me = await meResponse.json()
      adminUser = {
        id: me.userId,
        name: me.name || me.username,
        email: me.email,
        role: me.role === 'Admin' ? 'admin' : me.role,
      }
      if (data.token) sessionStorage.setItem('rentify_access_token', data.token)
      if (data.expiresAt) sessionStorage.setItem('rentify_token_expiry', data.expiresAt)
    }

    if (!adminUser || adminUser.role !== 'admin') {
      throw new Error('Access denied: not an admin')
    }

    signAdminIn(adminUser)
  }

  const adminLogout = async () => {
    if (!isDemoMode) {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' })
      } catch {
        // ignore — local clear always proceeds
      }
    }
    sessionStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem('rentify_access_token')
    sessionStorage.removeItem('rentify_token_expiry')
    setAdmin(null)
  }

  return (
    <AdminContext.Provider
      value={{ admin, isAdmin: Boolean(admin && admin.role === 'admin'), adminLogin, adminLogout, updateAdminProfile }}
    >
      {children}
    </AdminContext.Provider>
  )
}

AdminProvider.propTypes = { children: PropTypes.node.isRequired }

export function useAdmin() {
  const context = useContext(AdminContext)
  if (!context) throw new Error('useAdmin must be used inside an AdminProvider')
  return context
}
