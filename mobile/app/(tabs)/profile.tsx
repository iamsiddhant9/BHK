import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchMyLifestyle,
  updateMyLifestyle,
  type LifestylePreferences,
} from '../../src/api/flatmates';
import {
  fetchNotifications,
  markAllNotificationsRead,
  registerDeviceToken,
  type NotificationItem,
} from '../../src/api/moderation';
import {
  requestOtpChallenge,
  updateCurrentUser,
  uploadAvatar,
  verifyOtpChallenge,
  type Gender,
} from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

const NAVI_MUMBAI_LOCALITIES = [
  { slug: 'nerul', name: 'Nerul' },
  { slug: 'seawoods', name: 'Seawoods' },
  { slug: 'kharghar', name: 'Kharghar' },
  { slug: 'cbd-belapur', name: 'CBD Belapur' },
  { slug: 'vashi', name: 'Vashi' },
  { slug: 'sanpada', name: 'Sanpada' },
  { slug: 'juinagar', name: 'Juinagar' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, isLoading, setUser, logout } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gender, setGender] = useState<Gender>('unspecified');
  const [age, setAge] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [preferredLocalities, setPreferredLocalities] = useState<string[]>([]);
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [habits, setHabits] = useState<LifestylePreferences | null>(null);
  const [savingHabits, setSavingHabits] = useState(false);
  const [habitsMsg, setHabitsMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchNotifications()
      .then((res) => setNotifications(res.results))
      .catch(() => {});
    if (user.role === 'seeker') {
      fetchMyLifestyle()
        .then(setHabits)
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.profile.full_name || '');
    setPhoneNumber(user.phone_number || '');
    setGender(user.profile.gender || 'unspecified');
    setAge(user.profile.age ? String(user.profile.age) : '');
    setOrganizationName(user.profile.organization_name || '');
    setPreferredLocalities(user.profile.preferred_localities || []);
    setBudgetMin(user.profile.monthly_budget_min ? String(user.profile.monthly_budget_min) : '');
    setBudgetMax(user.profile.monthly_budget_max ? String(user.profile.monthly_budget_max) : '');
    setBio(user.profile.bio || '');
  }, [user]);

  if (isLoading) {
    return (
      <SafeAreaView edges={['top']} style={styles.centered}>
        <ActivityIndicator color={bhkColors.primary} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Your BHK Account</Text>
          <Text style={styles.subtitle}>
            Sign in or create an account to save flats, set lifestyle preferences, and message
            flatmates or owners.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/auth')}>
            <Text style={styles.primaryBtnText}>Sign in or Register</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const toggleLocality = (slug: string) => {
    setPreferredLocalities((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const updated = await updateCurrentUser({
        phone_number: phoneNumber.trim() || null,
        profile: {
          full_name: fullName.trim(),
          gender,
          age: age ? Number(age) : null,
          organization_name: organizationName.trim(),
          preferred_localities: preferredLocalities,
          monthly_budget_min: budgetMin ? Number(budgetMin) : null,
          monthly_budget_max: budgetMax ? Number(budgetMax) : null,
          bio: bio.trim(),
        },
      });
      setUser(updated);
      setStatusMsg('Profile saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickAvatar = async () => {
    if (!user) return;
    setErrorMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Photo library permission is required to upload an avatar.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    setUploadingAvatar(true);
    try {
      const updatedProfile = await uploadAvatar({
        uri: asset.uri,
        name: asset.fileName || 'avatar.jpg',
        mimeType: asset.mimeType || 'image/jpeg',
      });
      setUser({ ...user, profile: updatedProfile });
      setStatusMsg('Profile photo updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not upload avatar.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleEnablePush = async () => {
    setPushStatus(null);
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== 'granted') {
        setPushStatus('Notification permission denied.');
        return;
      }
      const tokenResult = await Notifications.getDevicePushTokenAsync();
      const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      await registerDeviceToken(String(tokenResult.data), platform);
      setPushStatus('Push notifications enabled for this device.');
    } catch (err) {
      setPushStatus(
        err instanceof Error
          ? `Device push unavailable in Expo Go (${err.message}). Ready in EAS build.`
          : 'Device push token unavailable in this simulator.'
      );
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            {user.profile.avatar_url ? (
              <Image source={{ uri: user.profile.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarFallbackText}>
                  {(user.profile.full_name || user.email).charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{user.profile.full_name}</Text>
              <Text style={styles.subtitle}>{user.email}</Text>
            </View>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>
                {user.role === 'seeker' ? 'Seeker' : user.role === 'owner' ? 'Owner' : 'Admin'}
              </Text>
            </View>
          </View>

          <Pressable
            style={styles.outlineBtn}
            onPress={() => void handlePickAvatar()}
            disabled={uploadingAvatar}
          >
            <Text style={styles.outlineBtnText}>
              {uploadingAvatar ? 'Uploading photo...' : 'Upload profile photo'}
            </Text>
          </Pressable>

          {(user.role === 'owner' || user.role === 'admin') && (
            <Pressable style={styles.primaryBtn} onPress={() => router.push('/owner')}>
              <Text style={styles.primaryBtnText}>Manage my property listings</Text>
            </Pressable>
          )}
          {user.role === 'admin' && (
            <Pressable style={styles.primaryBtn} onPress={() => router.push('/admin')}>
              <Text style={styles.primaryBtnText}>Open Admin Moderation</Text>
            </Pressable>
          )}
          <Pressable style={styles.outlineBtn} onPress={() => void logout()}>
            <Text style={styles.outlineBtnText}>Sign out</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Profile &amp; Housing Preferences</Text>

          {statusMsg && (
            <View style={styles.successBanner}>
              <Text style={styles.successBannerText}>{statusMsg}</Text>
            </View>
          )}
          {errorMsg && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          )}

          <Text style={styles.label}>Full name</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />

          <Text style={styles.label}>Phone number</Text>
          <TextInput
            style={styles.input}
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            placeholder="+919876543210"
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Gender (females see only female flatmates)</Text>
          <View style={styles.chipsWrap}>
            {(['female', 'male', 'other', 'unspecified'] as const).map((g) => {
              const selected = gender === g;
              const label =
                g === 'female'
                  ? 'Female'
                  : g === 'male'
                    ? 'Male'
                    : g === 'other'
                      ? 'Other'
                      : 'Unspecified';
              return (
                <Pressable
                  key={g}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => setGender(g)}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Age</Text>
          <TextInput
            style={styles.input}
            value={age}
            onChangeText={setAge}
            keyboardType="number-pad"
          />

          <Text style={styles.label}>College or workplace</Text>
          <TextInput
            style={styles.input}
            value={organizationName}
            onChangeText={setOrganizationName}
            placeholder="e.g. Terna Engineering College"
          />

          <Text style={styles.label}>Preferred Navi Mumbai localities</Text>
          <View style={styles.chipsWrap}>
            {NAVI_MUMBAI_LOCALITIES.map((loc) => {
              const selected = preferredLocalities.includes(loc.slug);
              return (
                <Pressable
                  key={loc.slug}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => toggleLocality(loc.slug)}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {loc.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Min budget (₹)</Text>
              <TextInput
                style={styles.input}
                value={budgetMin}
                onChangeText={setBudgetMin}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Max budget (₹)</Text>
              <TextInput
                style={styles.input}
                value={budgetMax}
                onChangeText={setBudgetMax}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <Text style={styles.label}>Short introduction</Text>
          <TextInput
            style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
            multiline
            value={bio}
            onChangeText={setBio}
          />

          <Pressable
            style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
            onPress={() => void handleSave()}
            disabled={saving}
          >
            <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save profile'}</Text>
          </Pressable>
        </View>

        {user.role === 'seeker' && habits && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Lifestyle Habits &amp; Compatibility</Text>
            <Text style={styles.subtitle}>
              Used in Matches to calculate compatibility with other Navi Mumbai flatmates.
            </Text>
            {habitsMsg && (
              <View style={styles.successBanner}>
                <Text style={styles.successBannerText}>{habitsMsg}</Text>
              </View>
            )}

            <Text style={styles.label}>Sleep schedule</Text>
            <View style={styles.chipsWrap}>
              {([
                ['early_sleeper', 'Before 10:30 PM'],
                ['moderate', '10:30 PM - 12:30 AM'],
                ['night_owl', 'After 12:30 AM'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[styles.chip, habits.sleep_schedule === key && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, sleep_schedule: key })}
                >
                  <Text
                    style={[styles.chipText, habits.sleep_schedule === key && styles.chipTextSelected]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Food preference</Text>
            <View style={styles.chipsWrap}>
              {([
                ['veg', 'Vegetarian'],
                ['non_veg', 'Non-Veg'],
                ['eggetarian', 'Eggetarian'],
                ['vegan', 'Vegan'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[styles.chip, habits.food_preference === key && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, food_preference: key })}
                >
                  <Text
                    style={[styles.chipText, habits.food_preference === key && styles.chipTextSelected]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Smoking</Text>
            <View style={styles.chipsWrap}>
              {([
                ['never', 'Non-smoker'],
                ['outside_only', 'Outside only'],
                ['occasionally', 'Occasionally'],
                ['regular', 'Regular'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[styles.chip, habits.smoking === key && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, smoking: key })}
                >
                  <Text
                    style={[styles.chipText, habits.smoking === key && styles.chipTextSelected]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Guests policy</Text>
            <View style={styles.chipsWrap}>
              {([
                ['no_guests', 'No guests'],
                ['rare_daytime', 'Daytime rare'],
                ['occasional', 'Occasional'],
                ['frequent', 'Frequent'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[styles.chip, habits.guests_policy === key && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, guests_policy: key })}
                >
                  <Text
                    style={[styles.chipText, habits.guests_policy === key && styles.chipTextSelected]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Cleanliness (1–5)</Text>
            <View style={styles.chipsWrap}>
              {[1, 2, 3, 4, 5].map((lvl) => (
                <Pressable
                  key={lvl}
                  style={[styles.chip, habits.cleanliness_level === lvl && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, cleanliness_level: lvl })}
                >
                  <Text
                    style={[
                      styles.chipText,
                      habits.cleanliness_level === lvl && styles.chipTextSelected,
                    ]}
                  >
                    {lvl}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Room sharing expectation</Text>
            <View style={styles.chipsWrap}>
              {([
                ['private_room', 'Private room'],
                ['shared_room', 'Shared room'],
                ['flexible', 'Flexible'],
              ] as const).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[styles.chip, habits.sharing_expectation === key && styles.chipSelected]}
                  onPress={() => setHabits({ ...habits, sharing_expectation: key })}
                >
                  <Text
                    style={[
                      styles.chipText,
                      habits.sharing_expectation === key && styles.chipTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.headerRow}>
              <Text style={[styles.subtitle, { flex: 1 }]}>Prefer vegetarian-only kitchen</Text>
              <Switch
                value={habits.kitchen_veg_only}
                onValueChange={(val) => setHabits({ ...habits, kitchen_veg_only: val })}
              />
            </View>

            <Pressable
              style={[styles.primaryBtn, savingHabits && { opacity: 0.7 }]}
              disabled={savingHabits}
              onPress={() => {
                setSavingHabits(true);
                setHabitsMsg(null);
                setErrorMsg(null);
                void updateMyLifestyle(habits)
                  .then((saved) => {
                    setHabits(saved);
                    setHabitsMsg('Lifestyle habits saved.');
                  })
                  .catch((err: Error) => setErrorMsg(err.message))
                  .finally(() => setSavingHabits(false));
              }}
            >
              <Text style={styles.primaryBtnText}>
                {savingHabits ? 'Saving...' : 'Save lifestyle habits'}
              </Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.sectionTitle}>Phone OTP &amp; Push Alerts</Text>
            {user.phone_verified && (
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>✓ Verified</Text>
              </View>
            )}
          </View>
          <Text style={styles.subtitle}>
            {user.phone_number
              ? `Registered number: ${user.phone_number}`
              : 'Save a phone number above first to verify via OTP.'}
          </Text>
          {otpStatus && (
            <View style={styles.successBanner}>
              <Text style={styles.successBannerText}>{otpStatus}</Text>
            </View>
          )}
          {user.phone_number && !user.phone_verified && (
            <>
              <Pressable
                style={styles.outlineBtn}
                onPress={() => {
                  setOtpStatus(null);
                  setErrorMsg(null);
                  void requestOtpChallenge({
                    target: user.phone_number || '',
                    purpose: 'phone_verify',
                  })
                    .then((res) => {
                      setOtpRequested(true);
                      setOtpStatus(
                        res.dev_code
                          ? `OTP sent. Dev preview code: ${res.dev_code}`
                          : 'OTP sent to your phone.'
                      );
                    })
                    .catch((err: Error) => setErrorMsg(err.message));
                }}
              >
                <Text style={styles.outlineBtnText}>
                  {otpRequested ? 'Resend phone OTP' : 'Verify phone via OTP'}
                </Text>
              </Pressable>
              {otpRequested && (
                <View style={styles.row}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={otpCode}
                    onChangeText={setOtpCode}
                    placeholder="6-digit OTP"
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                  <Pressable
                    style={[styles.primaryBtn, { paddingHorizontal: 16, marginTop: 0 }]}
                    onPress={() => {
                      void verifyOtpChallenge({
                        target: user.phone_number || '',
                        code: otpCode.trim(),
                        purpose: 'phone_verify',
                      })
                        .then(() => {
                          setUser({ ...user, phone_verified: true });
                          setOtpStatus('Phone verified.');
                          setOtpRequested(false);
                        })
                        .catch((err: Error) => setErrorMsg(err.message));
                    }}
                  >
                    <Text style={styles.primaryBtnText}>Verify</Text>
                  </Pressable>
                </View>
              )}
            </>
          )}

          <Pressable style={styles.outlineBtn} onPress={() => void handleEnablePush()}>
            <Text style={styles.outlineBtnText}>Register device for push alerts</Text>
          </Pressable>
          {pushStatus && <Text style={styles.subtitle}>{pushStatus}</Text>}
        </View>

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.sectionTitle}>Notifications ({notifications.length})</Text>
            {notifications.some((n) => !n.is_read) && (
              <Pressable
                onPress={() =>
                  void markAllNotificationsRead().then(() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
                  )
                }
              >
                <Text style={{ color: bhkColors.textPrimary, fontWeight: '700', fontSize: 12 }}>
                  Mark read
                </Text>
              </Pressable>
            )}
          </View>
          {notifications.length === 0 ? (
            <Text style={styles.subtitle}>You&apos;re all caught up.</Text>
          ) : (
            notifications.slice(0, 5).map((n) => (
              <View key={n.id} style={{ paddingVertical: 4 }}>
                <Text style={{ fontWeight: '600', color: bhkColors.textPrimary }}>{n.title}</Text>
                <Text style={styles.subtitle}>{n.body}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: bhkColors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { flex: 1, backgroundColor: bhkColors.canvas },
  scrollContent: { padding: 18, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 16,
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '700', color: bhkColors.textPrimary },
  subtitle: { fontSize: 13, color: bhkColors.textSecondary },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: bhkColors.textPrimary },
  rolePill: {
    backgroundColor: bhkColors.textPrimary,
    borderWidth: 1,
    borderColor: bhkColors.textPrimary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rolePillText: { fontSize: 12, fontWeight: '700', color: bhkColors.surface },
  avatarImg: { width: 52, height: 52, borderRadius: 26 },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: bhkColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: { color: bhkColors.onPrimary, fontSize: 20, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary, marginTop: 2 },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  row: { flexDirection: 'row', gap: 10 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  chipSelected: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  chipText: { fontSize: 12, fontWeight: '500', color: bhkColors.textPrimary },
  chipTextSelected: { color: bhkColors.onPrimary, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 14 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary },
  successBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 10, padding: 10 },
  successBannerText: { color: bhkColors.verifiedText, fontSize: 13, fontWeight: '600' },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 10, padding: 10 },
  errorBannerText: { color: bhkColors.dangerText, fontSize: 13, fontWeight: '600' },
});
