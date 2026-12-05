import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { requestOtpChallenge, type Gender } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, loginWithOtp, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/profile';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'password' | 'otp'>('password');
  const [role, setRole] = useState<'seeker' | 'owner'>('seeker');
  const [gender, setGender] = useState<Gender>('female');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestLoginOtp = async () => {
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
            await handleRequestLoginOtp();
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
          {mode === 'login' ? 'Welcome back to BHK.' : 'Create your BHK account.'}
        </h1>
        <p className="bhk-hero-subtitle">
          Finding flats and flatmates across Navi Mumbai, ab baaye haath ka khel.
        </p>
      </div>

      <div className="bhk-card">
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

        {mode === 'login' && (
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
                      : 'Send OTP code'}
                </button>
              </div>
            </>
          ) : (
            <>
              {mode === 'register' && (
                <>
                  <div className="bhk-field">
                    <span className="bhk-label">I am joining as</span>
                    <div className="bhk-role-grid">
                      <button
                        type="button"
                        className={`bhk-role-card ${role === 'seeker' ? 'active' : ''}`}
                        onClick={() => setRole('seeker')}
                      >
                        <strong>Flat Seeker</strong>
                        <span>Find flats, flatmates &amp; groups</span>
                      </button>
                      <button
                        type="button"
                        className={`bhk-role-card ${role === 'owner' ? 'active' : ''}`}
                        onClick={() => setRole('owner')}
                      >
                        <strong>Property Owner</strong>
                        <span>List flats &amp; manage enquiries</span>
                      </button>
                    </div>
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
                    <span className="bhk-label">Phone number (optional, OTP-ready)</span>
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
      </div>
    </section>
  );
}
