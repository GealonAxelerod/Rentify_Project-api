import { useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, ShieldCheck, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import { apiFetch, isDemoMode } from '../../lib/api';
import SettingsPageHeader from './SettingsPageHeader';
import LogoutConfirmationModal from '../../components/LogoutConfirmationModal';

function formatTimestamp(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

export default function LoginActivity() {
  const { user, logout } = useApp();
  const navigate = useNavigate();
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [dbActivity, setDbActivity] = useState({ challenges: [], authEvents: [] });
  const signOutButtonRef = useRef(null);

  useEffect(() => {
    if (isDemoMode) return;
    apiFetch('/api/user/login-activity')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        setDbActivity({
          challenges: Array.isArray(data.challenges) ? data.challenges : [],
          authEvents: Array.isArray(data.authEvents) ? data.authEvents : [],
        });
      })
      .catch(() => {});
  }, []);

  const logEntry = useMemo(() => {
    if (!user?.email) return null;
    try {
      const saved = localStorage.getItem('rentify_login_log');
      const log = saved ? JSON.parse(saved) : [];
      return Array.isArray(log)
        ? log.find(e => e.email === user.email) ?? null
        : null;
    } catch {
      return null;
    }
  }, [user?.email]);

  const lastLogin = formatTimestamp(logEntry?.lastLogin);
  const lastLogout = formatTimestamp(logEntry?.lastLogout);

  return (
    <div className="page settings-page" style={{ minHeight: '100vh', background: 'var(--surface-2)' }}>
      <SettingsPageHeader title="Login Activity" />

      <div className="settings-page-body">
        <div style={{ background: 'var(--accent-softer)', borderRadius: 14, padding: 14, display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 20 }}>
          <ShieldCheck size={20} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
          <p style={{ fontSize: 13, color: 'var(--accent)', lineHeight: 1.5 }}>
            This page shows your sign-in history recorded on this device. Device, location, and IP data are not collected.
          </p>
        </div>

        <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>
          Current Session
        </p>

        <div style={{
          background: 'var(--surface)', borderRadius: 14, border: '1px solid var(--line-1)',
          padding: 16, marginBottom: 20,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, flexShrink: 0,
              background: 'var(--accent-soft)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Monitor size={20} color="var(--accent)" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-1)' }}>This device</p>
                <span style={{
                  padding: '2px 8px', borderRadius: 8, fontSize: 10, fontWeight: 700,
                  background: 'var(--success-light)', color: 'var(--success)',
                }}>Active</span>
              </div>
              <p style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 2 }}>{user?.email}</p>
            </div>
          </div>

          <button
            ref={signOutButtonRef}
            onClick={() => setLogoutConfirmationOpen(true)}
            style={{
              width: '100%', marginTop: 12, padding: 10, borderRadius: 10,
              border: '1.5px solid var(--danger-line)', background: 'var(--danger-soft)',
              color: 'var(--danger)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--danger-softer)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--danger-soft)'; }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>

        {(lastLogin || lastLogout) && (
          <>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>
              Recorded on This Device
            </p>
            <div style={{
              background: 'var(--surface)', borderRadius: 14, border: '1px solid var(--line-1)',
              padding: 16, marginBottom: 20,
            }}>
              {lastLogin && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: lastLogout ? 12 : 0, borderBottom: lastLogout ? '1px solid var(--line-1)' : 'none' }}>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Last sign-in</span>
                  <span style={{ fontSize: 13, color: 'var(--ink-1)', fontWeight: 600 }}>{lastLogin}</span>
                </div>
              )}
              {lastLogout && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: lastLogin ? 12 : 0 }}>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>Last sign-out</span>
                  <span style={{ fontSize: 13, color: 'var(--ink-1)', fontWeight: 600 }}>{lastLogout}</span>
                </div>
              )}
            </div>
          </>
        )}
        {dbActivity.challenges.length > 0 && (
          <>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>
              Account Sign-In History
            </p>
            <div style={{
              background: 'var(--surface)', borderRadius: 14, border: '1px solid var(--line-1)',
              padding: 16, marginBottom: 20,
            }}>
              {dbActivity.challenges.slice(0, 10).map((entry, idx) => (
                <div
                  key={entry.logId || idx}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '8px 0',
                    borderBottom: idx < Math.min(dbActivity.challenges.length, 10) - 1 ? '1px solid var(--line-1)' : 'none',
                  }}
                >
                  <div>
                    <span style={{ fontSize: 13, color: 'var(--ink-1)', fontWeight: 600 }}>Sign-in attempt</span>
                    {entry.ipAddress && (
                      <span style={{ fontSize: 12, color: 'var(--ink-4)', marginLeft: 8 }}>IP: {entry.ipAddress}</span>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>{formatTimestamp(entry.createdAt)}</span>
                </div>
              ))}
            </div>
          </>
        )}
        <LogoutConfirmationModal
          open={logoutConfirmationOpen}
          onClose={() => setLogoutConfirmationOpen(false)}
          onConfirm={async () => {
            setLogoutConfirmationOpen(false);
            await logout();
            navigate('/login', { replace: true });
          }}
          role={user?.role || 'Customer'}
          userName={user?.name}
          userEmail={user?.email}
          userAvatar={user?.profileImage || user?.avatar}
          returnFocusRef={signOutButtonRef}
        />
      </div>
    </div>
  );
}
