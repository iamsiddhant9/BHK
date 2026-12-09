import { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { fetchAuthConfig, requestOtpChallenge } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { bhkColors } from '../theme/tokens';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { user, isLoading, login, loginWithOtp, register } = useAuth();

  const [dismissed, setDismissed] = useState(false);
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
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!ready) {
      setDelayElapsed(false);
      return;
    }
    const timer = setTimeout(() => setDelayElapsed(true), 2400);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    fetchAuthConfig()
      .then((cfg) => setEmailOtpEnabled(cfg.email_otp_enabled))
      .catch(() => setEmailOtpEnabled(false));
  }, []);

  const visible = ready && delayElapsed && !isLoading && !user && !dismissed;

  const handleRequestOtp = async () => {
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
          ? `OTP sent. Dev preview code: ${res.dev_code}`
          : 'OTP sent to your email.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send email OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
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
      setDismissed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => setDismissed(true)}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <Image
              source={require('../../assets/logo-horizontal.png')}
              style={styles.logo}
              resizeMode="contain"
            />
            <Pressable
              style={styles.closeBtn}
              onPress={() => setDismissed(true)}
              accessibilityLabel="Close sign in popup"
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <Text style={styles.title}>
            {mode === 'login' ? 'Sign in to findmeflats' : 'Quick sign up'}
          </Text>
          <Text style={styles.sub}>
            Save Navi Mumbai flats, check flatmate matches, and chat with owners.
          </Text>

          <GoogleSignInButton
            role={isOwner ? 'owner' : 'seeker'}
            onSuccess={() => setDismissed(true)}
            onError={(msg) => setError(msg)}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.segmented}>
            <Pressable
              style={[styles.segBtn, mode === 'login' && styles.segBtnActive]}
              onPress={() => {
                setMode('login');
                setError(null);
              }}
            >
              <Text style={[styles.segText, mode === 'login' && styles.segTextActive]}>Sign in</Text>
            </Pressable>
            <Pressable
              style={[styles.segBtn, mode === 'register' && styles.segBtnActive]}
              onPress={() => {
                setMode('register');
                setLoginMethod('password');
                setError(null);
              }}
            >
              <Text style={[styles.segText, mode === 'register' && styles.segTextActive]}>
                Sign up
              </Text>
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
            {mode === 'login' && emailOtpEnabled && (
              <View style={styles.row}>
                <Pressable
                  style={[
                    styles.methodChip,
                    loginMethod === 'password' && styles.methodChipActive,
                  ]}
                  onPress={() => {
                    setLoginMethod('password');
                    setError(null);
                  }}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      loginMethod === 'password' && styles.methodChipTextActive,
                    ]}
                  >
                    Password
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.methodChip, loginMethod === 'otp' && styles.methodChipActive]}
                  onPress={() => {
                    setLoginMethod('otp');
                    setError(null);
                  }}
                >
                  <Text
                    style={[
                      styles.methodChipText,
                      loginMethod === 'otp' && styles.methodChipTextActive,
                    ]}
                  >
                    Email OTP
                  </Text>
                </Pressable>
              </View>
            )}

            {error && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            {otpHint && (
              <View style={styles.successBanner}>
                <Text style={styles.successText}>{otpHint}</Text>
              </View>
            )}

            {mode === 'login' && loginMethod === 'otp' ? (
              <>
                <Text style={styles.label}>Registered email</Text>
                <TextInput
                  style={styles.input}
                  value={otpEmail}
                  onChangeText={setOtpEmail}
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholderTextColor={bhkColors.textSecondary}
                />
                {otpSent && (
                  <>
                    <Text style={styles.label}>6-digit code</Text>
                    <TextInput
                      style={styles.input}
                      value={otpCode}
                      onChangeText={setOtpCode}
                      placeholder="123456"
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholderTextColor={bhkColors.textSecondary}
                    />
                  </>
                )}
                <Pressable
                  style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
                  onPress={() => void handleSubmit()}
                  disabled={submitting}
                >
                  <Text style={styles.primaryBtnText}>
                    {submitting ? 'Please wait...' : otpSent ? 'Verify & Sign in' : 'Send email OTP'}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                {mode === 'register' && (
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Full name (e.g. Aarav Mehta)"
                    placeholderTextColor={bhkColors.textSecondary}
                  />
                )}

                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Email address"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholderTextColor={bhkColors.textSecondary}
                />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password (min 8 chars)"
                  secureTextEntry
                  placeholderTextColor={bhkColors.textSecondary}
                />

                {mode === 'register' && (
                  <>
                    <View style={styles.ownerSwitchRow}>
                      <Text style={styles.ownerSwitchLabel}>I want to list a flat (Owner)</Text>
                      <Switch
                        value={isOwner}
                        onValueChange={setIsOwner}
                        trackColor={{ true: bhkColors.primary }}
                      />
                    </View>
                    <Text style={styles.laterNote}>
                      Add gender, habits, and phone number later in Profile.
                    </Text>
                  </>
                )}

                <Pressable
                  style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
                  onPress={() => void handleSubmit()}
                  disabled={submitting}
                >
                  <Text style={styles.primaryBtnText}>
                    {submitting
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign in'
                        : 'Create account'}
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>

          <Pressable style={styles.guestBtn} onPress={() => setDismissed(true)}>
            <Text style={styles.guestText}>Continue browsing as guest</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 18,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  logo: { width: 126, height: 24 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: bhkColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  title: { fontSize: 20, fontWeight: '700', color: bhkColors.textPrimary },
  sub: { fontSize: 12, color: bhkColors.textSecondary, marginBottom: 4 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: bhkColors.border },
  dividerText: { fontSize: 11, color: bhkColors.textSecondary },
  segmented: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    padding: 4,
    marginBottom: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  segBtnActive: { backgroundColor: bhkColors.surface },
  segText: { fontSize: 13, fontWeight: '600', color: bhkColors.textSecondary },
  segTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  methodChip: {
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  methodChipActive: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  methodChipText: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
  methodChipTextActive: { color: bhkColors.onPrimary, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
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
  ownerSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  ownerSwitchLabel: { fontSize: 13, color: bhkColors.textPrimary, fontWeight: '500' },
  laterNote: { fontSize: 11, color: bhkColors.textSecondary },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  guestBtn: { alignItems: 'center', paddingVertical: 6 },
  guestText: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 6, padding: 8 },
  errorText: { color: bhkColors.dangerText, fontSize: 12 },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 6, padding: 8 },
  successText: { color: bhkColors.verifiedText, fontSize: 12 },
});
