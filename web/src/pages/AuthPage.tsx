import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchAuthConfig, requestOtpChallenge } from '../api/client';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, loginWithOtp, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/profile';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [emailOtpEnabled, setEmailOtpEnabled] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthConfig()
      .then((cfg) => setEmailOtpEnabled(cfg.email_otp_enabled))
      .catch(() => setEmailOtpEnabled(false));
  }, []);

  const handleRequestLoginOtp = async () => {
    setError(null);
    setOtpHint(null);
    const cleaned = otpEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Enter your registered email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestOtpChallenge({ target: cleaned, purpose: 'login' });
      setOtpSent(true);
      setOtpHint(
        res.dev_code
          ? `Verification code sent. Dev OTP: ${res.dev_code}`
          : 'Verification code sent to your email.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send email OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        if (loginMethod === 'otp') {
          if (!otpSent) {
            setSubmitting(false);
            await handleRequestLoginOtp();
            return;
          }
          await loginWithOtp(otpEmail.trim().toLowerCase(), otpCode.trim());
        } else {
          await login(email.trim(), password);
        }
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
          {mode === 'login' ? 'Welcome back to findmeflats.' : 'Quick sign up.'}
        </h1>
        <p className="bhk-hero-subtitle">
          Verified zero-brokerage homes across Navi Mumbai.
        </p>
      </div>

      <div className="bhk-card">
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
              setLoginMethod('password');
              setError(null);
            }}
          >
            Create account
          </button>
        </div>

        {mode === 'login' && emailOtpEnabled && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button
              type="button"
              className={`bhk-chip ${loginMethod === 'password' ? 'selected' : ''}`}
              onClick={() => {
                setLoginMethod('password');
                setError(null);
              }}
            >
              Password
            </button>
            <button
              type="button"
              className={`bhk-chip ${loginMethod === 'otp' ? 'selected' : ''}`}
              onClick={() => {
                setLoginMethod('otp');
                setError(null);
              }}
            >
              Email OTP
            </button>
          </div>
        )}

        {error && (
          <div className="bhk-alert bhk-alert-error" role="alert">
            {error}
          </div>
        )}
        {otpHint && (
          <div className="bhk-alert bhk-alert-success" role="status">
            {otpHint}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bhk-form">
          {mode === 'login' && loginMethod === 'otp' ? (
            <>
              <label className="bhk-field">
                <span className="bhk-label">Registered email address</span>
                <input
                  type="email"
                  className="bhk-input"
                  value={otpEmail}
                  onChange={(e) => setOtpEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>

              {otpSent && (
                <label className="bhk-field">
                  <span className="bhk-label">6-digit verification code</span>
                  <input
                    type="text"
                    className="bhk-input"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    minLength={6}
                    maxLength={6}
                    required
                  />
                </label>
              )}

              <div style={{ display: 'flex', gap: 10 }}>
                {otpSent && (
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    disabled={submitting}
                    onClick={() => void handleRequestLoginOtp()}
                  >
                    Resend code
                  </button>
                )}
                <button type="submit" className="bhk-btn-primary" style={{ flex: 1 }} disabled={submitting}>
                  {submitting
                    ? 'Please wait...'
                    : otpSent
                      ? 'Verify & Sign in'
                      : 'Send email OTP'}
                </button>
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
        </form>
      </div>
    </section>
  );
}
