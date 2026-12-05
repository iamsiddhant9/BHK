import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { requestOtpChallenge, type Gender } from '../src/api/client';
import { useAuth } from '../src/context/AuthContext';
import { bhkColors } from '../src/theme/tokens';

export default function AuthScreen() {
  const router = useRouter();
  const { login, loginWithOtp, register } = useAuth();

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
      setError(err instanceof Error ? err.message : 'Could not request OTP.');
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
      router.replace('/(tabs)/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </Pressable>

        <Text style={styles.title}>
          {mode === 'login' ? 'Welcome back to BHK.' : 'Create your BHK account.'}
        </Text>
        <Text style={styles.subtitle}>
          Finding flats and flatmates across Navi Mumbai, ab baaye haath ka khel.
        </Text>

        <View style={styles.card}>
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
                Create account
              </Text>
            </Pressable>
          </View>

          {mode === 'login' && (
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
              <Pressable
                style={[styles.methodChip, loginMethod === 'password' && styles.methodChipActive]}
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
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}
          {otpHint && (
            <View style={styles.successBanner}>
              <Text style={styles.successBannerText}>{otpHint}</Text>
            </View>
          )}

          {mode === 'login' && loginMethod === 'otp' ? (
            <>
              <Text style={styles.label}>Registered email or phone</Text>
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
                  <Text style={styles.label}>I am joining as</Text>
                  <View style={styles.roleRow}>
                    <Pressable
                      style={[styles.roleCard, role === 'seeker' && styles.roleCardActive]}
                      onPress={() => setRole('seeker')}
                    >
                      <Text style={styles.roleTitle}>Flat Seeker</Text>
                      <Text style={styles.roleSub}>Find flats &amp; flatmates</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.roleCard, role === 'owner' && styles.roleCardActive]}
                      onPress={() => setRole('owner')}
                    >
                      <Text style={styles.roleTitle}>Property Owner</Text>
                      <Text style={styles.roleSub}>List flats &amp; manage visits</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.label}>Gender (females match only with females)</Text>
                  <View style={styles.roleRow}>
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

                  <Text style={styles.label}>Full name</Text>
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="e.g. Aarav Mehta"
                    placeholderTextColor={bhkColors.textSecondary}
                  />

                  <Text style={styles.label}>Phone number (optional)</Text>
                  <TextInput
                    style={styles.input}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="+919876543210"
                    keyboardType="phone-pad"
                    placeholderTextColor={bhkColors.textSecondary}
                  />
                </>
              )}

              <Text style={styles.label}>Email address</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
                placeholderTextColor={bhkColors.textSecondary}
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Minimum 8 characters"
                secureTextEntry
                placeholderTextColor={bhkColors.textSecondary}
              />

              <Pressable
                style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
                onPress={() => void handleSubmit()}
                disabled={submitting}
              >
                <Text style={styles.primaryBtnText}>
                  {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 18, paddingBottom: 32 },
  backBtn: { marginBottom: 14, alignSelf: 'flex-start' },
  backBtnText: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  title: { fontSize: 24, fontWeight: '700', color: bhkColors.textPrimary, marginBottom: 6 },
  subtitle: { fontSize: 14, color: bhkColors.textSecondary, marginBottom: 18 },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 16,
    gap: 10,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    padding: 4,
    marginBottom: 6,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 6, alignItems: 'center' },
  segBtnActive: { backgroundColor: bhkColors.surface },
  segText: { fontSize: 14, fontWeight: '600', color: bhkColors.textSecondary },
  segTextActive: { color: bhkColors.textPrimary },
  roleRow: { flexDirection: 'row', gap: 10 },
  roleCard: {
    flex: 1,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 10,
    padding: 12,
  },
  roleCardActive: {
    borderColor: bhkColors.primary,
    backgroundColor: bhkColors.primarySoft,
  },
  roleTitle: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  roleSub: { fontSize: 11, color: bhkColors.textSecondary, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary, marginTop: 4 },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 15 },
  errorBanner: {
    backgroundColor: bhkColors.dangerBg,
    borderRadius: 8,
    padding: 10,
  },
  errorBannerText: { color: bhkColors.dangerText, fontSize: 13, fontWeight: '500' },
  successBanner: {
    backgroundColor: bhkColors.verifiedBg,
    borderRadius: 8,
    padding: 10,
  },
  successBannerText: { color: bhkColors.verifiedText, fontSize: 13, fontWeight: '500' },
  methodChip: {
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  methodChipActive: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  methodChipText: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
  methodChipTextActive: { color: bhkColors.onPrimary, fontWeight: '700' },
});
