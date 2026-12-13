import { useState } from 'react';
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
import { useAuth } from '../context/AuthContext';
import { bhkColors } from '../theme/tokens';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AuthPromptModal({ ready = true }: { ready?: boolean }) {
  const { user, isLoading, login, register } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [isOwner, setIsOwner] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = ready && !isLoading && !user;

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
      onRequestClose={() => {}}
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
          </View>

          <Text style={styles.title}>
            {mode === 'register'
              ? 'Sign up to enter findmeflats'
              : mode === 'forgot'
                ? 'Reset your password'
                : 'Sign in to findmeflats'}
          </Text>
          <Text style={styles.sub}>
            {mode === 'forgot'
              ? 'Enter your email address to receive a 6-digit reset code.'
              : 'Create your account or sign in to explore Navi Mumbai flats, PGs, and flatmate matches.'}
          </Text>

          {mode === 'forgot' ? (
            <ScrollView style={{ maxHeight: 360 }}>
              <ForgotPasswordForm
                initialEmail={email}
                onSuccess={() => {}}
                onBackToLogin={() => {
                  setMode('login');
                  setError(null);
                }}
              />
            </ScrollView>
          ) : (
            <>
              <GoogleSignInButton
                role={isOwner ? 'owner' : 'seeker'}
                onSuccess={() => {}}
                onError={(msg) => setError(msg)}
              />

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.segmented}>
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
              </View>

              <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
                {error && (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                )}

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

                {mode === 'login' && (
                  <Pressable
                    onPress={() => {
                      setMode('forgot');
                      setError(null);
                    }}
                    style={{ alignSelf: 'flex-end' }}
                  >
                    <Text style={styles.forgotLink}>Forgot password?</Text>
                  </Pressable>
                )}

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
                      : mode === 'register'
                        ? 'Create account & enter'
                        : 'Sign in'}
                  </Text>
                </Pressable>
              </ScrollView>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 36, 66, 0.92)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    backgroundColor: bhkColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 18,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  logo: { width: 126, height: 24 },
  title: { fontSize: 20, fontWeight: '700', color: bhkColors.textPrimary },
  sub: { fontSize: 12, color: bhkColors.textSecondary, marginBottom: 4 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: bhkColors.border },
  dividerText: { fontSize: 11, color: bhkColors.textSecondary },
  segmented: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    padding: 3,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  segBtnActive: { backgroundColor: bhkColors.surface },
  segText: { fontSize: 13, fontWeight: '600', color: bhkColors.textSecondary },
  segTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  ownerSwitchLabel: { fontSize: 13, color: bhkColors.textPrimary, fontWeight: '500' },
  laterNote: { fontSize: 11, color: bhkColors.textSecondary },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  forgotLink: { color: bhkColors.primary, fontSize: 12.5, fontWeight: '600' },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 6, padding: 8 },
  errorText: { color: bhkColors.dangerText, fontSize: 12 },
});
