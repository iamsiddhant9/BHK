import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useAuth } from '../context/AuthContext';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { user, isLoading, login, register } = useAuth();
  const location = useLocation();

  const [dismissed, setDismissed] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!ready) {
      setDelayElapsed(false);
      return;
    }
    const timer = window.setTimeout(() => setDelayElapsed(true), 2400);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (!ready || !delayElapsed || isLoading || user || dismissed || location.pathname === '/auth') {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          role: isOwner ? 'owner' : 'seeker',
        });
      }
      setDismissed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="bhk-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bhk-modal-card">
        <div className="bhk-modal-top">
          <img src={logoHorizontal} alt="findmeflats." style={{ height: 24, width: 'auto' }} />
          <button
            type="button"
            className="bhk-modal-close"
            aria-label="Close sign in popup"
            onClick={() => setDismissed(true)}
          >
            ✕
          </button>
        </div>

        <h2 id="auth-modal-title" style={{ margin: '0 0 4px', fontSize: 22 }}>
          {mode === 'login' ? 'Sign in to findmeflats' : 'Quick sign up'}
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
          Save Navi Mumbai flats, check flatmate matches, and chat with owners.
        </p>

        <GoogleSignInButton
          role={isOwner ? 'owner' : 'seeker'}
          onSuccess={() => setDismissed(true)}
          onError={(msg) => setError(msg)}
        />

        <div className="bhk-auth-divider">
          <span>or</span>
        </div>

        <div className="bhk-segmented">
          <button
            type="button"
            className={`bhk-segmented-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={`bhk-segmented-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div className="bhk-alert bhk-alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bhk-form">
          {mode === 'register' && (
                <label className="bhk-field">
                  <span className="bhk-label">Full name</span>
                  <input
                    type="text"
                    className="bhk-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Mehta"
                    required
                    minLength={2}
                  />
                </label>
              )}

              <label className="bhk-field">
                <span className="bhk-label">Email address</span>
                <input
                  type="email"
                  className="bhk-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Password</span>
                <input
                  type="password"
                  className="bhk-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  required
                  minLength={8}
                />
              </label>

              {mode === 'register' && (
                <>
                  <label className="bhk-owner-check">
                    <input
                      type="checkbox"
                      checked={isOwner}
                      onChange={(e) => setIsOwner(e.target.checked)}
                    />
                    <span>I want to list my flat (Flat Owner account)</span>
                  </label>
                  <p className="bhk-auth-later-note">
                    You can add gender, flatmate habits, and phone number later in Profile.
                  </p>
                </>
              )}

              <button type="submit" className="bhk-btn-primary" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </button>
        </form>

        <button
          type="button"
          className="bhk-link-center"
          style={{ marginTop: 12 }}
          onClick={() => setDismissed(true)}
        >
          Continue browsing as guest
        </button>
      </div>
    </div>
  );
}
