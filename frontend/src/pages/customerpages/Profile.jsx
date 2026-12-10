import { useRef, useState, useMemo } from 'react';
import { Camera, User, Mail, MapPin, Phone, Calendar, CalendarDays, Edit2, Shield, Bell, LogOut, Trash2, Check, Heart, ChevronRight, Settings, IdCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import BackButton from '../../components/BackButton';
import LogoutConfirmationModal from '../../components/LogoutConfirmationModal';
import './Profile.css';

export default function Profile() {
  const navigate = useNavigate();
  const { logout, user, updateUser, rentals, favorites } = useApp();
  const fileInputRef = useRef(null);
  const logoutTriggerRef = useRef(null);
  const [editMode, setEditMode] = useState(false);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [profile, setProfile] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    location: user?.location || '',
    joined: 'January 2024',
  });
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const scale = Math.max(size / image.width, size / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        const context = canvas.getContext('2d');
        context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
        const resized = canvas.toDataURL('image/jpeg', 0.88);
        setProfileImage(resized);
        updateUser({ profileImage: resized });
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const toggleEdit = () => {
    if (editMode) updateUser(profile);
    setEditMode(!editMode);
  };

  const initials = (profile.name || 'R')
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  // Formats the phone for display so staff can reach owners. Recognizes
  // PH formats (+63 / 09…) and renders them as "+63 XXX XXX XXX"; other
  // values pass through unchanged.
  const formatPhoneDisplay = (raw) => {
    const value = (raw || '').trim();
    if (!value) return '';
    const digits = value.replace(/\D/g, '');
    if (value.startsWith('+') && digits.startsWith('63')) {
      const rest = digits.slice(2);
      if (rest.length === 9 && rest.startsWith('9')) {
        return `+63 ${rest.slice(0, 3)} ${rest.slice(3)}`;
      }
      return `+${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('639')) {
      return `+63 ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }
    if (digits.length === 10 && digits.startsWith('09')) {
      return `+63 ${digits.slice(1, 4)} ${digits.slice(4)}`;
    }
    return value;
  };

  // tel: link that dials correctly from a PH phone (09… → +63…).
  const telHref = (raw) => {
    const digits = (raw || '').replace(/\D/g, '');
    if (!digits) return null;
    if (digits.startsWith('0')) return `tel:+63${digits.slice(1)}`;
    return `tel:${digits}`;
  };

  const handleLogout = async () => {
    setLogoutConfirmationOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  // Compute stats from rentals and favorites
  const stats = useMemo(() => {
    const userRentals = rentals.filter(r => r.ownerId === user?.id || r.userId === user?.id);
    const rentalsCount = userRentals.length;
    const favoritesCount = favorites?.size ?? 0;
    return { rentalsCount, favoritesCount };
  }, [rentals, user?.id, favorites]);

  return (
    <div className="page profile-page">
      <header className="home-section profile-header">
        <div className="search-title-row profile-title-row">
          <BackButton label="Back to previous page" />
          <h1>Profile</h1>
        </div>
      </header>

      {/* Avatar Section */}
      <section className="profile-banner" aria-label="Profile summary">
        <div className="profile-avatar">
          {profileImage ? (
            <img src={profileImage} alt={profile.name} />
          ) : (
            <div className="profile-avatar-initials">{initials}</div>
          )}
          <button
            type="button"
            className="profile-photo-button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Change profile photo"
          >
            <Camera size={15} aria-hidden="true" />
          </button>
          <input ref={fileInputRef} className="profile-photo-input" type="file" accept="image/*" onChange={handlePhotoChange} />
        </div>
        <h2 className="profile-banner-name">{profile.name}</h2>
        <p className="profile-banner-email">{profile.email}</p>
      </section>

      {/* Stats */}
      <div className="profile-stats" aria-label="Rental and favorite totals">
        {[
          { label: 'Rentals', value: stats.rentalsCount.toString(), icon: CalendarDays, to: '/my-rentals' },
          { label: 'Favorites', value: stats.favoritesCount.toString(), icon: Heart, to: '/favorites' },
        ].map(stat => (
          <article
            className="profile-stat-card"
            key={stat.label}
            role="button"
            tabIndex={0}
            onClick={() => navigate(stat.to)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate(stat.to);
              }
            }}
            style={{ cursor: 'pointer' }}
            aria-label={`View ${stat.label}`}
          >
            <div className="profile-stat-content">
              <span className="profile-stat-icon"><stat.icon size={20} aria-hidden="true" /></span>
              <div className="profile-stat-copy">
                <strong>{stat.value}</strong>
                <span className="profile-stat-label">{stat.label}</span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Info Fields */}
      <section className="profile-card" aria-labelledby="profile-info-heading">
        <div className="profile-section-heading">
          <span className="profile-section-icon"><IdCard size={18} aria-hidden="true" /></span>
          <h2 id="profile-info-heading">Account information</h2>
          {editMode && (
            <button className="profile-info-save" type="button" onClick={toggleEdit}>
              <Check size={15} aria-hidden="true" /> Save
            </button>
          )}
        </div>
        <div className="profile-info-list">
          {[
            { icon: User, label: 'Name', key: 'name' },
            { icon: Mail, label: 'Email', key: 'email' },
            { icon: Phone, label: 'Phone', key: 'phone', isPhone: true },
            { icon: MapPin, label: 'Location', key: 'location' },
            { icon: Calendar, label: 'Member since', key: 'joined', readonly: true },
          ].map(({ icon: Icon, label, key, readonly, isPhone }) => {
            const displayValue = isPhone
              ? (profile[key] ? formatPhoneDisplay(profile[key]) : 'No phone number yet')
              : profile[key];
            return (
            <div className="profile-info-row" key={key}>
              <span className="profile-row-icon"><Icon size={18} aria-hidden="true" /></span>
              <div className="profile-info-copy">
                <span className="profile-info-label">{label}</span>
              {editMode && !readonly ? (
                <input
                  value={profile[key]}
                  onChange={e => setProfile(prev => ({ ...prev, [key]: e.target.value }))}
                  className="input-field profile-info-input"
                  aria-label={label}
                  type={isPhone ? 'tel' : 'text'}
                  placeholder={isPhone ? '+63 917 123 4567' : label}
                />
              ) : isPhone && profile[key] ? (
                <a
                  className="profile-info-value"
                  style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}
                  href={telHref(profile[key])}
                >
                  {displayValue}
                </a>
              ) : (
                <span className="profile-info-value">{displayValue}</span>
              )}
              </div>
              {!editMode && !readonly && (
                <button
                  type="button"
                  className="profile-row-edit"
                  onClick={() => setEditMode(true)}
                  aria-label={`Edit ${label}`}
                >
                  <Edit2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          );
          })}
        </div>
      </section>

      {/* Settings Links */}
      <section className="profile-card" aria-labelledby="profile-settings-heading">
        <div className="profile-section-heading">
          <span className="profile-section-icon"><Settings size={18} aria-hidden="true" /></span>
          <h2 id="profile-settings-heading">Settings</h2>
        </div>
        {[
          { icon: Shield, label: 'Account Settings', path: '/account-settings' },
          { icon: Bell, label: 'Notifications', path: '/notifications-settings' },
        ].map(({ icon: Icon, label, path }) => (
          <button className="profile-nav-row" key={label} onClick={() => navigate(path)} type="button">
            <span className="profile-row-icon"><Icon size={18} aria-hidden="true" /></span>
            <span className="profile-nav-label">{label}</span>
            <ChevronRight className="profile-nav-chevron" size={18} aria-hidden="true" />
          </button>
        ))}
      </section>

      {/* Danger Zone */}
      <section className="profile-danger-card" aria-labelledby="profile-danger-heading">
        <h2 id="profile-danger-heading">Danger zone</h2>
        <button className="profile-danger-row profile-delete-row" onClick={() => navigate('/delete-account')} type="button">
          <span className="profile-row-icon"><Trash2 size={18} aria-hidden="true" /></span>
          <span>Delete Account</span>
          <ChevronRight className="profile-nav-chevron" size={18} aria-hidden="true" />
        </button>
        <button
          ref={logoutTriggerRef}
          className="profile-danger-row profile-logout-row"
          onClick={() => setLogoutConfirmationOpen(true)}
          type="button"
        >
          <span className="profile-row-icon"><LogOut size={18} aria-hidden="true" /></span>
          <span>Sign out</span>
          <ChevronRight className="profile-nav-chevron" size={18} aria-hidden="true" />
        </button>
      </section>

      <LogoutConfirmationModal
        open={logoutConfirmationOpen}
        onClose={() => setLogoutConfirmationOpen(false)}
        onConfirm={handleLogout}
        role={user?.role || 'Customer'}
        userName={user?.name}
        userEmail={user?.email}
        userAvatar={profileImage || user?.avatar}
        returnFocusRef={logoutTriggerRef}
      />
    </div>
  );
}
