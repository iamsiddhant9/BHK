import { useState, type FormEvent } from 'react';
import { confirmPasswordReset, requestPasswordReset } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function ForgotPasswordForm({
  initialEmail = '',
  onSuccess,
  onBackToLogin,
}: {
  initialEmail?: string;
  onSuccess: () => void;
  onBackToLogin: () => void;
}) {
  const { setUser } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      setCodeSent(true);
      setNotice(
        res.dev_code
          ? `${res.detail} (Dev code: ${res.dev_code})`
          : res.detail
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await confirmPasswordReset({
        email,
        code,
        new_password: newPassword,
      });
      setUser(res.user);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bhk-form">
      {error && (
        <div className="bhk-alert bhk-alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="bhk-alert bhk-alert-success" role="status">
          {notice}
        </div>
      )}

      {!codeSent ? (
        <form onSubmit={handleRequestCode} className="bhk-form">
          <label className="bhk-field">
            <span className="bhk-label">Account email address</span>
            <input
              type="email"
              className="bhk-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          <button type="submit" className="bhk-btn-primary" disabled={submitting}>
            {submitting ? 'Sending code...' : 'Send 6-digit reset code'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmReset} className="bhk-form">
          <label className="bhk-field">
            <span className="bhk-label">6-digit reset code</span>
            <input
              type="text"
              inputMode="numeric"
              className="bhk-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter 6-digit code"
              required
              minLength={6}
              maxLength={6}
            />
          </label>
          <label className="bhk-field">
            <span className="bhk-label">New password</span>
            <input
              type="password"
              className="bhk-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              required
              minLength={8}
            />
          </label>
          <button type="submit" className="bhk-btn-primary" disabled={submitting}>
            {submitting ? 'Resetting password...' : 'Reset password & sign in'}
          </button>
          <button
            type="button"
            className="bhk-link-btn"
            onClick={() => {
              setCodeSent(false);
              setError(null);
            }}
          >
            Use a different email or resend code
          </button>
        </form>
      )}

      <button type="button" className="bhk-link-btn" onClick={onBackToLogin}>
        ← Back to Sign in
      </button>
    </div>
  );
}
