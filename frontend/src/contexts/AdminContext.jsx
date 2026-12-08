import { createContext, useContext, useState } from 'react'
import PropTypes from 'prop-types'
import { apiFetch, isDemoMode } from '../lib/api'

const AdminContext = createContext(null)

// sessionStorage clears when the browser tab is closed.
const STORAGE_KEY = 'rentify_admin_session'

function readSavedAdmin() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    const parsed = saved ? JSON.parse(saved) : null
    return parsed ? parsed : null
  } catch {
    return null
  }
}

export function AdminProvider({ children }) {
  const [admin, setAdmin] = useState(readSavedAdmin)

  const signAdminIn = (profile) => {
    const safeAdmin = {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      role: profile.role,
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(safeAdmin))
    setAdmin(safeAdmin)
  }

  const adminLogin = async ({ email, password }) => {
    const response = await apiFetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    let data = {};
    try { data = await response.json(); } catch { /* empty body */ }

    if (!response.ok) throw new Error(data.error || data.message || 'Unauthorized');

    let adminUser;
    if (isDemoMode) {
      // Demo mock returns { Admin: { id, name, email, role: 'admin' } }.
      adminUser = data.Admin ?? data.admin;
    } else {
      // Real admin-login issues only { message, token, expiresAt } — no user
      // object — so rebuild the admin identity from the database via /me with
      // the fresh token, then hand that JWT to the shared access-token slot the
      // admin pages' apiFetch calls authenticate through.
      const meResponse = await apiFetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${data.token}` },
      });
      if (!meResponse.ok) throw new Error(data.error || data.message || 'Unauthorized');
      const me = await meResponse.json();
      adminUser = {
        id: me.userId,
        name: me.name || me.username,
        email: me.email,
        role: me.role === 'Admin' ? 'admin' : me.role,
      };
      if (data.token) {
        sessionStorage.setItem('rentify_access_token', data.token);
      }
      if (data.expiresAt) {
        sessionStorage.setItem('rentify_token_expiry', data.expiresAt);
      }
    }

    if (!adminUser || adminUser.role !== 'admin') {
      throw new Error('Access denied: not an admin');
    }

    signAdminIn(adminUser);
  }

  const adminLogout = () => {
    sessionStorage.removeItem(STORAGE_KEY)
    // Wipe the admin JWT from the shared access-token slot so a logged-out
    // admin tab never keeps authenticating API calls.
    sessionStorage.removeItem('rentify_access_token')
    sessionStorage.removeItem('rentify_token_expiry')
    setAdmin(null)
  }

  return (
    <AdminContext.Provider
      value={{ admin, isAdmin: Boolean(admin && admin.role === 'admin'), adminLogin, adminLogout }}
    >
      {children}
    </AdminContext.Provider>
  )
}

AdminProvider.propTypes = { children: PropTypes.node.isRequired }

export function useAdmin() {
  const context = useContext(AdminContext)
  if (!context) {
    throw new Error('useAdmin must be used inside an AdminProvider')
  }
  return context
}
