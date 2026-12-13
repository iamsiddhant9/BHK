import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { confirmPasswordReset, requestPasswordReset } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { bhkColors } from '../theme/tokens';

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

  const handleRequestCode = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      setCodeSent(true);
      setNotice(res.dev_code ? `${res.detail} (Dev code: ${res.dev_code})` : res.detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async () => {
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
    <View style={styles.wrap}>
      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
      {notice && (
        <View style={styles.successBanner}>
          <Text style={styles.successText}>{notice}</Text>
        </View>
      )}

      {!codeSent ? (
        <>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Account email address"
            autoCapitalize="none"
            keyboardType="email-address"
            placeholderTextColor={bhkColors.textSecondary}
          />
          <Pressable
            style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
            onPress={() => void handleRequestCode()}
            disabled={submitting}
          >
            <Text style={styles.primaryBtnText}>
              {submitting ? 'Sending code...' : 'Send 6-digit reset code'}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            placeholder="6-digit reset code"
            keyboardType="number-pad"
            maxLength={6}
            placeholderTextColor={bhkColors.textSecondary}
          />
          <TextInput
            style={styles.input}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="New password (min 8 chars)"
            secureTextEntry
            placeholderTextColor={bhkColors.textSecondary}
          />
          <Pressable
            style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
            onPress={() => void handleConfirmReset()}
            disabled={submitting}
          >
            <Text style={styles.primaryBtnText}>
              {submitting ? 'Resetting password...' : 'Reset password & sign in'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setCodeSent(false);
              setError(null);
            }}
          >
            <Text style={styles.linkText}>Use a different email or resend code</Text>
          </Pressable>
        </>
      )}

      <Pressable onPress={onBackToLogin}>
        <Text style={styles.linkText}>← Back to Sign in</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  linkText: { color: bhkColors.primary, fontSize: 12.5, fontWeight: '600', paddingVertical: 2 },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 6, padding: 8 },
  errorText: { color: bhkColors.dangerText, fontSize: 12 },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 6, padding: 8 },
  successText: { color: bhkColors.verifiedText, fontSize: 12 },
});
