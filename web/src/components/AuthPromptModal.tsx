import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import logoHorizontal from '../assets/logo-horizontal.png';
import { requestOtpChallenge, type Gender } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { user, isLoading, login, loginWithOtp, register } = useAuth();
  const location = useLocation();

  const [dismissed, setDismissed] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [role, setRole] = useState<'seeker' | 'owner'>('seeker');
  const [gender, setGender] = useState<Gender>('female');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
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

  const handleRequestOtp = async () => {
    setError(null);
    setOtpHint(null);
    if (!otpTarget.trim()) {
      setError('Enter your registered email or phone number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestOtpChallenge({ target: otpTarget.trim(), purpose: 'login' });
      setOtpSent(true);
      setOtpHint(
        res.dev_code
          ? `Verification code sent. Dev OTP: ${res.dev_code}`
          : 'Verification code sent to your email / phone.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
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
            await handleRequestOtp();
            return;
          }
          await loginWithOtp(otpTarget.trim(), otpCode.trim());
        } else {
          await login(email.trim(), password);
        }
      } else {
        await register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          role,
          gender,
          phone_number: phone.trim() || undefined,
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
          <img src={logoHorizontal} alt="bhk." style={{ height: 26, width: 'auto' }} />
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
          {mode === 'login' ? 'Sign in to BHK' : 'Create your BHK account'}
        </h2>
        <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
          Save verified Navi Mumbai flats, see flatmate matches, and chat with owners directly.
        </p>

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

        {mode === 'login' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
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
              Email / Phone OTP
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
                <span className="bhk-label">Registered email or phone number</span>
                <input
                  type="text"
                  className="bhk-input"
                  value={otpTarget}
                  onChange={(e) => setOtpTarget(e.target.value)}
                  placeholder="aarav@bhk.local or +919820022001"
                  required
                />
              </label>

              {otpSent && (
                <label className="bhk-field">
                  <span className="bhk-label">6-digit code</span>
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

              <button type="submit" className="bhk-btn-primary" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : otpSent
                    ? 'Verify & Sign in'
                    : 'Send OTP code'}
              </button>
            </>
          ) : (
            <>
              {mode === 'register' && (
                <>
                  <div className="bhk-role-grid">
                    <button
                      type="button"
                      className={`bhk-role-card ${role === 'seeker' ? 'active' : ''}`}
                      onClick={() => setRole('seeker')}
                    >
                      <strong>Flat Seeker</strong>
                      <span>Find flats &amp; flatmates</span>
                    </button>
                    <button
                      type="button"
                      className={`bhk-role-card ${role === 'owner' ? 'active' : ''}`}
                      onClick={() => setRole('owner')}
                    >
                      <strong>Property Owner</strong>
                      <span>List verified flats</span>
                    </button>
                  </div>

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

                  <label className="bhk-field">
                    <span className="bhk-label">Gender (females match only with females)</span>
                    <select
                      className="bhk-input"
                      value={gender}
                      onChange={(e) => setGender(e.target.value as Gender)}
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                      <option value="unspecified">Prefer not to say</option>
                    </select>
                  </label>

                  <label className="bhk-field">
                    <span className="bhk-label">Phone number (optional)</span>
                    <input
                      type="tel"
                      className="bhk-input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919876543210"
                    />
                  </label>
                </>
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
