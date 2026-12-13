import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ForgotPasswordForm } from '../src/components/ForgotPasswordForm';
import { GoogleSignInButton } from '../src/components/GoogleSignInButton';
import { useAuth } from '../src/context/AuthContext';
import { bhkColors } from '../src/theme/tokens';

export default function AuthScreen() {
  const router = useRouter();
  const { login, register } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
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
          {mode === 'login'
            ? 'Welcome back to findmeflats.'
            : mode === 'forgot'
              ? 'Reset your password.'
              : 'Quick sign up.'}
        </Text>
        <Text style={styles.subtitle}>
          {mode === 'forgot'
            ? 'We will email a 6-digit code to verify your account.'
            : 'Verified zero-brokerage homes across Navi Mumbai.'}
        </Text>

        <View style={styles.card}>
          {mode === 'forgot' ? (
            <ForgotPasswordForm
              initialEmail={email}
              onSuccess={() => router.replace('/(tabs)/profile')}
              onBackToLogin={() => {
                setMode('login');
                setError(null);
              }}
            />
          ) : (
            <>
              <GoogleSignInButton
                role={isOwner ? 'owner' : 'seeker'}
                onSuccess={() => router.replace('/(tabs)/profile')}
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

              {error && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{error}</Text>
                </View>
              )}

              {mode === 'register' && (
                    <>
                      <Text style={styles.label}>Full name</Text>
                      <TextInput
                        style={styles.input}
                        value={fullName}
                        onChangeText={setFullName}
                        placeholder="e.g. Aarav Mehta"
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

                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Password</Text>
                    {mode === 'login' && (
                      <Pressable
                        onPress={() => {
                          setMode('forgot');
                          setError(null);
                        }}
                      >
                        <Text style={styles.forgotLink}>Forgot password?</Text>
                      </Pressable>
                    )}
                  </View>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Minimum 8 characters"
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
                        Add gender, flatmate habits, and phone number later in Profile.
                      </Text>
                    </>
                  )}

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
  backBtn: { marginBottom: 14 },
  backBtnText: { fontSize: 14, fontWeight: '600', color: bhkColors.textPrimary },
  title: { fontSize: 26, fontWeight: '700', color: bhkColors.textPrimary, marginBottom: 6 },
  subtitle: { fontSize: 14, color: bhkColors.textSecondary, marginBottom: 18 },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 18,
    gap: 12,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: bhkColors.border },
  dividerText: { fontSize: 12, color: bhkColors.textSecondary },
  segmented: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    padding: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  segBtnActive: { backgroundColor: bhkColors.surface },
  segText: { fontSize: 14, fontWeight: '600', color: bhkColors.textSecondary },
  segTextActive: { color: bhkColors.textPrimary },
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
  ownerSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  ownerSwitchLabel: { fontSize: 13, color: bhkColors.textPrimary, fontWeight: '500' },
  laterNote: { fontSize: 12, color: bhkColors.textSecondary },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  forgotLink: { color: bhkColors.primary, fontSize: 12.5, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontSize: 15, fontWeight: '700' },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 8, padding: 10 },
  errorBannerText: { color: bhkColors.dangerText, fontSize: 13 },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 8, padding: 10 },
  successBannerText: { color: bhkColors.verifiedText, fontSize: 13 },
});
