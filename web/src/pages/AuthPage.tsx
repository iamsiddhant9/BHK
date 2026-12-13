import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ForgotPasswordForm } from '../components/ForgotPasswordForm';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/profile';

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bhk-auth-wrapper">
      <div className="bhk-hero" style={{ marginBottom: 20 }}>
        <h1 className="bhk-hero-title">
          {mode === 'login'
            ? 'Welcome back to findmeflats.'
            : mode === 'forgot'
              ? 'Reset your password.'
              : 'Quick sign up.'}
        </h1>
        <p className="bhk-hero-subtitle">
          {mode === 'forgot'
            ? 'We will email a 6-digit code to verify your account.'
            : 'Verified zero-brokerage homes across Navi Mumbai.'}
        </p>
      </div>

      <div className="bhk-card">
        {mode === 'forgot' ? (
          <ForgotPasswordForm
            initialEmail={email}
            onSuccess={() => navigate(redirectTo, { replace: true })}
            onBackToLogin={() => {
              setMode('login');
              setError(null);
            }}
          />
        ) : (
          <>
            <GoogleSignInButton
              role={isOwner ? 'owner' : 'seeker'}
              onSuccess={() => navigate(redirectTo, { replace: true })}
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
                Create account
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
                        You can fill in your gender, habits, and phone number later in Profile.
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
          </>
        )}
      </div>
    </section>
  );
}
