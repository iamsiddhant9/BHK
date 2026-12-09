import { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { requestOtpChallenge, type Gender } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { bhkColors } from '../theme/tokens';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { user, isLoading, login, loginWithOtp, register } = useAuth();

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
    const timer = setTimeout(() => setDelayElapsed(true), 2400);
    return () => clearTimeout(timer);
  }, [ready]);

  const visible = ready && delayElapsed && !isLoading && !user && !dismissed;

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
          ? `OTP sent. Dev preview code: ${res.dev_code}`
          : 'OTP sent to your email / phone.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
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
    <Modal
      visible={visible}
      transparent
      animationType="fade"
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
              accessibilityLabel="bhk."
            />
            <Pressable style={styles.closeBtn} onPress={() => setDismissed(true)}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <Text style={styles.title}>
            {mode === 'login' ? 'Sign in to BHK' : 'Create your BHK account'}
          </Text>
          <Text style={styles.sub}>
            Save flats, unlock flatmate matching, and chat directly with owners.
          </Text>

          <View style={styles.segmented}>
            <Pressable
              style={[styles.segBtn, mode === 'login' && styles.segBtnActive]}
              onPress={() => {
                setMode('login');
                setError(null);
              }}
            >
              <Text style={[styles.segText, mode === 'login' && styles.segTextActive]}>
                Sign in
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segBtn, mode === 'register' && styles.segBtnActive]}
              onPress={() => {
                setMode('register');
                setError(null);
              }}
            >
              <Text style={[styles.segText, mode === 'register' && styles.segTextActive]}>
                Sign up
              </Text>
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 370 }} contentContainerStyle={{ gap: 8 }}>
            {mode === 'login' && (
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
                    Email / Phone OTP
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
                <Text style={styles.label}>Email or phone</Text>
                <TextInput
                  style={styles.input}
                  value={otpTarget}
                  onChangeText={setOtpTarget}
                  placeholder="aarav@bhk.local or +919820022001"
                  autoCapitalize="none"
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
                    {submitting ? 'Please wait...' : otpSent ? 'Verify & Sign in' : 'Send OTP'}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                {mode === 'register' && (
                  <>
                    <View style={styles.row}>
                      <Pressable
                        style={[styles.roleCard, role === 'seeker' && styles.roleCardActive]}
                        onPress={() => setRole('seeker')}
                      >
                        <Text style={styles.roleTitle}>Flat Seeker</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.roleCard, role === 'owner' && styles.roleCardActive]}
                        onPress={() => setRole('owner')}
                      >
                        <Text style={styles.roleTitle}>Property Owner</Text>
                      </Pressable>
                    </View>

                    <Text style={styles.label}>Gender (females match only with females)</Text>
                    <View style={styles.row}>
                      {(['female', 'male', 'other'] as const).map((g) => (
                        <Pressable
                          key={g}
                          style={[styles.roleCard, gender === g && styles.roleCardActive]}
                          onPress={() => setGender(g)}
                        >
                          <Text style={styles.roleTitle}>
                            {g === 'female' ? 'Female' : g === 'male' ? 'Male' : 'Other'}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <TextInput
                      style={styles.input}
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Full name (e.g. Aarav Mehta)"
                      placeholderTextColor={bhkColors.textSecondary}
                    />
                    <TextInput
                      style={styles.input}
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="Phone number (optional)"
                      keyboardType="phone-pad"
                      placeholderTextColor={bhkColors.textSecondary}
                    />
                  </>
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
  logo: { width: 88, height: 26 },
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
  roleCard: {
    flex: 1,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  roleCardActive: { borderColor: bhkColors.primary, backgroundColor: bhkColors.primarySoft },
  roleTitle: { fontSize: 12, fontWeight: '700', color: bhkColors.textPrimary },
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
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  guestBtn: { paddingVertical: 8, alignItems: 'center', marginTop: 2 },
  guestText: { fontSize: 13, fontWeight: '600', color: bhkColors.textSecondary },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 6, padding: 8 },
  errorText: { color: bhkColors.dangerText, fontSize: 12 },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 6, padding: 8 },
  successText: { color: bhkColors.verifiedText, fontSize: 12 },
});
