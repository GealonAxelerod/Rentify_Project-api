import { useState } from 'react';
import PasswordStrengthIndicator from '../../components/PasswordStrengthIndicator';
import { KeyRound, LockKeyhole, LogIn, Mail, UserRound, UserPlus } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import AuthLayout from '../../components/AuthLayout';

export default function OwnerAuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { loginOwner, registerOwner } = useApp();
  const isSetup = new URLSearchParams(location.search).get('setup') === 'true';
  const [ownerId, setOwnerId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bootstrapCode, setBootstrapCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      if (isSetup) {
        await registerOwner({
          ownerId: Number(ownerId),
          email: email.trim(),
          password,
          bootstrapCode,
        });
      }
      await loginOwner({ email: email.trim(), password, remember });
      navigate('/messages', { replace: true });
    } catch (submitError) {
      setError(submitError.message || 'Unable to access the Owner account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      variant="register"
      eyebrow="RENTIFY OWNER"
      title={isSetup ? 'Initialize Owner access' : 'Owner sign in'}
      description={isSetup
        ? 'Initialize the verified canonical Owner account using its deployment-provided one-time code.'
        : 'Sign in to read and reply to private customer conversations.'}
      footer={(
        <>
          {isSetup
            ? <>Already initialized? <Link to="/owner/login">Owner sign in</Link></>
            : <>First access? <Link to="/owner/login?setup=true">Initialize Owner access</Link></>}
          <span> · </span>
          <Link to="/login">Customer sign in</Link>
        </>
      )}
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        {isSetup && (
          <div className="auth-field">
            <label htmlFor="owner-id">Verified Owner account ID</label>
            <div className="auth-input-wrap">
              <UserRound aria-hidden="true" />
              <input
                className="auth-input"
                id="owner-id"
                type="number"
                min="1"
                step="1"
                autoComplete="off"
                value={ownerId}
                onChange={(event) => setOwnerId(event.target.value)}
                required
              />
            </div>
          </div>
        )}

        <div className="auth-field">
          <label htmlFor="owner-email">Owner email address</label>
          <div className="auth-input-wrap">
            <Mail aria-hidden="true" />
            <input
              className="auth-input"
              id="owner-email"
              type="email"
              autoComplete="username"
              placeholder="owner@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          <PasswordStrengthIndicator password={password} />
        </div>

        <div className="auth-field">
          <label htmlFor="owner-password">Password</label>
          <div className="auth-input-wrap">
            <LockKeyhole aria-hidden="true" />
            <input
              className="auth-input"
              id="owner-password"
              type="password"
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              minLength={8}
              maxLength={128}
              placeholder={isSetup ? 'Create a secure password' : 'Enter your password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          <PasswordStrengthIndicator password={password} />
        </div>

        {isSetup && (
          <div className="auth-field">
            <label htmlFor="owner-bootstrap-code">One-time bootstrap code</label>
            <div className="auth-input-wrap">
              <KeyRound aria-hidden="true" />
              <input
                className="auth-input"
                id="owner-bootstrap-code"
                type="password"
                autoComplete="off"
                minLength={32}
                maxLength={256}
                value={bootstrapCode}
                onChange={(event) => setBootstrapCode(event.target.value)}
                required
              />
            </div>
          </div>
        )}

        {!isSetup && (
          <div className="auth-options">
            <label className="auth-checkbox">
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              <span>Remember me</span>
            </label>
          </div>
        )}

        {error && <div className="auth-error" role="alert">{error}</div>}

        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSetup ? <UserPlus size={17} aria-hidden="true" /> : <LogIn size={17} aria-hidden="true" />}
          {isSubmitting
            ? (isSetup ? 'Initializing…' : 'Signing in…')
            : (isSetup ? 'Initialize and sign in' : 'Sign in')}
        </button>
      </form>
    </AuthLayout>
  );
}
