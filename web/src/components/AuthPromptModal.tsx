import { useState, type FormEvent } from 'react';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useAuth } from '../context/AuthContext';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { isLoading, user, login, register } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready || isLoading || user) {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="bhk-modal-backdrop"
      style={{ backgroundColor: 'rgba(15, 36, 66, 0.92)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bhk-modal-card">
        <div className="bhk-modal-top" style={{ justifyContent: 'flex-start' }}>
          <img src={logoHorizontal} alt="findmeflats." style={{ height: 24, width: 'auto' }} />
        </div>

        <h2 id="auth-modal-title" style={{ margin: '0 0 4px', fontSize: 22 }}>
          {mode === 'register'
            ? 'Sign up to enter findmeflats'
            : mode === 'forgot'
              ? 'Reset your password'
              : 'Sign in to findmeflats'}
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
          {mode === 'forgot'
            ? 'Enter your email address to receive a 6-digit reset code.'
            : 'Create your account or sign in to explore Navi Mumbai flats, PGs, and flatmate matches.'}
        </p>

        {mode === 'forgot' ? (
          <ForgotPasswordForm
            initialEmail={email}
            onSuccess={() => {}}
            onBackToLogin={() => {
              setMode('login');
              setError(null);
            }}
          />
        ) : (
          <>
            <GoogleSignInButton
              role={isOwner ? 'owner' : 'seeker'}
              onSuccess={() => {}}
              onError={(msg) => setError(msg)}
            />

            <div className="bhk-auth-divider">
              <span>or</span>
            </div>

            <div className="bhk-segmented">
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
                <div className="bhk-label-row">
                  <span className="bhk-label">Password</span>
                  {mode === 'login' && (
                    <button
                      type="button"
                      className="bhk-link-btn"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                      }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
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
                  : mode === 'register'
                    ? 'Create account & enter'
                    : 'Sign in'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
