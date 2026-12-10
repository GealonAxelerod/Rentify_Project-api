import { useState, useEffect } from 'react';
import { Bell, Mail, Smartphone, CheckCircle, Clock } from 'lucide-react';
import SettingsPageHeader from './SettingsPageHeader';
import { apiFetch, isDemoMode } from '../../lib/api';
import { getApiErrorMessage } from '../../lib/apiErrors';

export default function NotificationPrefs() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:00');

  const [prefs, setPrefs] = useState({
    pushRentalUpdates: true,
    pushMessages: true,
    pushOffers: true,
    pushReminders: true,
    pushPromotions: false,
    emailRentalUpdates: true,
    emailMessages: true,
    emailOffers: true,
    emailReminders: true,
    emailPromotions: false,
    emailWeeklyDigest: false,
    smsRentalUpdates: false,
    smsUrgentOnly: true,
  });

  useEffect(() => {
    if (isDemoMode) return;
    apiFetch('/api/user/preferences')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        const np = data?.notificationPreferences;
        if (!np) return;
        setPrefs(prev => ({
          pushRentalUpdates: np.pushRentalUpdates ?? prev.pushRentalUpdates,
          pushMessages: np.pushMessages ?? prev.pushMessages,
          pushOffers: np.pushOffers ?? prev.pushOffers,
          pushReminders: np.pushReminders ?? prev.pushReminders,
          pushPromotions: np.pushPromotions ?? prev.pushPromotions,
          emailRentalUpdates: np.emailRentalUpdates ?? prev.emailRentalUpdates,
          emailMessages: np.emailMessages ?? prev.emailMessages,
          emailOffers: np.emailOffers ?? prev.emailOffers,
          emailReminders: np.emailReminders ?? prev.emailReminders,
          emailPromotions: np.emailPromotions ?? prev.emailPromotions,
          emailWeeklyDigest: np.emailWeeklyDigest ?? prev.emailWeeklyDigest,
          smsRentalUpdates: np.smsRentalUpdates ?? prev.smsRentalUpdates,
          smsUrgentOnly: np.smsUrgentOnly ?? prev.smsUrgentOnly,
        }));
        if (np.quietHours?.start) setQuietStart(np.quietHours.start);
        if (np.quietHours?.end) setQuietEnd(np.quietHours.end);
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setError('');
    setSaving(true);
    try {
      if (!isDemoMode) {
        const response = await apiFetch('/api/user/notification-preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...prefs, quietHours: { start: quietStart, end: quietEnd } }),
        });
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Failed to save preferences.'));
        }
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const sections = [
    {
      title: 'Push Notifications',
      icon: Bell,
      items: [
        { key: 'pushRentalUpdates', label: 'Rental Updates', desc: 'Booking confirmations, extensions, returns' },
        { key: 'pushMessages', label: 'New Messages', desc: 'Chat messages from Rentify Support' },
        { key: 'pushOffers', label: 'Offers & Deals', desc: 'Special offers on items you viewed' },
        { key: 'pushReminders', label: 'Reminders', desc: 'Upcoming rentals, return deadlines' },
        { key: 'pushPromotions', label: 'Promotions', desc: 'Marketing campaigns and announcements' },
      ],
    },
    {
      title: 'Email Notifications',
      icon: Mail,
      items: [
        { key: 'emailRentalUpdates', label: 'Rental Updates', desc: 'Booking confirmations, extensions, returns' },
        { key: 'emailMessages', label: 'New Messages', desc: 'Chat messages from Rentify Support' },
        { key: 'emailOffers', label: 'Offers & Deals', desc: 'Special offers on items you viewed' },
        { key: 'emailReminders', label: 'Reminders', desc: 'Upcoming rentals, return deadlines' },
        { key: 'emailPromotions', label: 'Promotions', desc: 'Marketing campaigns and announcements' },
        { key: 'emailWeeklyDigest', label: 'Weekly Digest', desc: 'Summary of your activity each week' },
      ],
    },
    {
      title: 'SMS Notifications',
      icon: Smartphone,
      items: [
        { key: 'smsRentalUpdates', label: 'Rental Updates', desc: 'Critical rental status changes only' },
        { key: 'smsUrgentOnly', label: 'Urgent Only', desc: 'Only send SMS for time-sensitive alerts' },
      ],
    },
  ];

  return (
    <div className="page settings-page notification-prefs-page">
      <SettingsPageHeader title="Notifications" />

      <main className="settings-page-content notification-prefs-content">
        {saved && (
          <div className="settings-page-toast" role="status">
            <CheckCircle size={18} aria-hidden="true" /> Preferences saved
          </div>
        )}

        <section className="settings-section-card notification-master-card">
          <label className="notification-master-row">
            <span className="notification-channel-icon">
              <Bell size={20} aria-hidden="true" />
            </span>
            <span className="notification-option-copy">
              <span className="notification-option-title">All Notifications</span>
              <span className="notification-option-description">Master switch for all notification channels</span>
            </span>
            <input
              className="notification-checkbox"
              type="checkbox"
              checked={prefs.pushRentalUpdates || prefs.emailRentalUpdates}
              onChange={e => {
                const checked = e.target.checked;
                setPrefs(prev => ({
                  ...prev,
                  pushRentalUpdates: checked,
                  pushMessages: checked,
                  pushOffers: checked,
                  pushReminders: checked,
                  pushPromotions: checked,
                  emailRentalUpdates: checked,
                  emailMessages: checked,
                  emailOffers: checked,
                  emailReminders: checked,
                  emailPromotions: checked,
                  emailWeeklyDigest: checked,
                  smsRentalUpdates: checked,
                }));
              }}
            />
          </label>
        </section>

        {sections.map(section => {
          const Icon = section.icon;
          return (
            <section className="settings-section-card notification-category" key={section.title}>
              <h2 className="notification-category-heading">
                <Icon size={19} aria-hidden="true" />
                {section.title}
              </h2>
              <div className="notification-category-options">
                {section.items.map((item, index) => (
                  <label className="notification-setting-row" key={item.key}>
                    <span className="notification-option-copy">
                      <span className="notification-option-title">{item.label}</span>
                      <span className="notification-option-description">{item.desc}</span>
                    </span>
                    <input
                      className="notification-checkbox"
                      type="checkbox"
                      checked={prefs[item.key]}
                      onChange={e => setPrefs(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    />
                    {index < section.items.length - 1 && <span className="notification-row-divider" aria-hidden="true" />}
                  </label>
                ))}
              </div>
            </section>
          );
        })}

        <section className="settings-section-card notification-quiet-card">
          <div className="notification-quiet-heading">
            <span className="notification-channel-icon">
              <Clock size={20} aria-hidden="true" />
            </span>
            <span className="notification-option-copy">
              <span className="notification-option-title">Quiet Hours</span>
              <span className="notification-option-description">Silence non-urgent notifications</span>
            </span>
          </div>

          <div className="notification-time-range">
            <label>
              <span>Start</span>
              <input type="time" value={quietStart} onChange={e => setQuietStart(e.target.value)} className="input-field" />
            </label>
            <label>
              <span>End</span>
              <input type="time" value={quietEnd} onChange={e => setQuietEnd(e.target.value)} className="input-field" />
            </label>
          </div>
        </section>

        <button className="btn-primary notification-save-button" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
        {error && <p style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8, textAlign: 'center' }}>{error}</p>}
      </main>
    </div>
  );
}
