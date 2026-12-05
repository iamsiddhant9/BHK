import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  fetchMyLifestyle,
  updateMyLifestyle,
  type LifestylePreferences,
} from '../api/flatmates';
import {
  changePassword,
  requestOtpChallenge,
  updateCurrentUser,
  uploadAvatar,
  verifyOtpChallenge,
  type Gender,
  type Occupation,
} from '../api/client';
import {
  fetchNotifications,
  markAllNotificationsRead,
  type NotificationItem,
} from '../api/moderation';
import { useAuth } from '../context/AuthContext';

const NAVI_MUMBAI_LOCALITIES = [
  { slug: 'nerul', name: 'Nerul' },
  { slug: 'seawoods', name: 'Seawoods' },
  { slug: 'kharghar', name: 'Kharghar' },
  { slug: 'cbd-belapur', name: 'CBD Belapur' },
  { slug: 'vashi', name: 'Vashi' },
  { slug: 'sanpada', name: 'Sanpada' },
  { slug: 'juinagar', name: 'Juinagar' },
];

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gender, setGender] = useState<Gender>('unspecified');
  const [age, setAge] = useState('');
  const [occupation, setOccupation] = useState<Occupation>('student');
  const [organizationName, setOrganizationName] = useState('');
  const [preferredCity, setPreferredCity] = useState('Navi Mumbai');
  const [preferredLocalities, setPreferredLocalities] = useState<string[]>([]);
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [bio, setBio] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [habits, setHabits] = useState<LifestylePreferences | null>(null);
  const [savingHabits, setSavingHabits] = useState(false);
  const [habitsStatus, setHabitsStatus] = useState<string | null>(null);
  const [habitsError, setHabitsError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotifications()
      .then((res) => {
        setNotifications(res.results);
        setUnreadNotifs(res.unread_count);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.role === 'seeker') {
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
    setOccupation(user.profile.occupation || 'student');
    setOrganizationName(user.profile.organization_name || '');
    setPreferredCity(user.profile.preferred_city || 'Navi Mumbai');
    setPreferredLocalities(user.profile.preferred_localities || []);
    setBudgetMin(user.profile.monthly_budget_min ? String(user.profile.monthly_budget_min) : '');
    setBudgetMax(user.profile.monthly_budget_max ? String(user.profile.monthly_budget_max) : '');
    setMoveInDate(user.profile.move_in_date || '');
    setBio(user.profile.bio || '');
  }, [user]);

  if (!user) return null;

  const toggleLocality = (slug: string) => {
    setPreferredLocalities((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await updateCurrentUser({
        phone_number: phoneNumber.trim() || null,
        profile: {
          full_name: fullName.trim(),
          gender,
          age: age ? Number(age) : null,
          occupation,
          organization_name: organizationName.trim(),
          preferred_city: preferredCity.trim() || 'Navi Mumbai',
          preferred_localities: preferredLocalities,
          monthly_budget_min: budgetMin ? Number(budgetMin) : null,
          monthly_budget_max: budgetMax ? Number(budgetMax) : null,
          move_in_date: moveInDate || null,
          bio: bio.trim(),
        },
      });
      setUser(updated);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setError(null);
    setMessage(null);
    try {
      const updatedProfile = await uploadAvatar(file);
      setUser({ ...user, profile: updatedProfile });
      setMessage('Profile photo updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload avatar.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveHabits = async (e: FormEvent) => {
    e.preventDefault();
    if (!habits) return;
    setSavingHabits(true);
    setHabitsStatus(null);
    setHabitsError(null);
    try {
      const updated = await updateMyLifestyle(habits);
      setHabits(updated);
      setHabitsStatus('Lifestyle habits saved. Your compatibility scores are updated.');
    } catch (err) {
      setHabitsError(err instanceof Error ? err.message : 'Could not save lifestyle habits.');
    } finally {
      setSavingHabits(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    setPasswordError(null);
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordStatus('Password updated.');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not change password.');
    }
  };

  return (
    <section className="bhk-stack">
      <div className="bhk-card bhk-profile-header">
        <div className="bhk-profile-identity">
          {user.profile.avatar_url ? (
            <img
              src={user.profile.avatar_url}
              alt={user.profile.full_name}
              className="bhk-avatar-img"
            />
          ) : (
            <div className="bhk-avatar-fallback">
              {(user.profile.full_name || user.email).charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>{user.profile.full_name}</h1>
            <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
              {user.email}
            </p>
            <div className="bhk-inline-badges">
              <span className="bhk-badge-pill" style={{ textTransform: 'capitalize' }}>
                {user.role === 'seeker' ? 'Flat Seeker' : user.role === 'owner' ? 'Property Owner' : 'Admin'}
              </span>
              {user.profile.is_verified && (
                <span className="bhk-status-pill bhk-status-ok">✓ Verified</span>
              )}
            </div>
          </div>
        </div>

        <div className="bhk-profile-actions">
          <label className="bhk-btn-outline" style={{ cursor: 'pointer' }}>
            {uploadingAvatar ? 'Uploading...' : 'Upload photo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarChange}
              hidden
            />
          </label>
          <button type="button" className="bhk-btn-outline" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </div>

      <div className="bhk-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Profile &amp; Housing Preferences</h2>

        {message && <div className="bhk-alert bhk-alert-success">{message}</div>}
        {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

        <form onSubmit={handleSaveProfile} className="bhk-form">
          <div className="bhk-form-grid">
            <label className="bhk-field">
              <span className="bhk-label">Full name</span>
              <input
                type="text"
                className="bhk-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Phone number</span>
              <input
                type="tel"
                className="bhk-input"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+919876543210"
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Gender (females see only female flatmates)</span>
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
              <span className="bhk-label">Age</span>
              <input
                type="number"
                className="bhk-input"
                min={18}
                max={99}
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Occupation</span>
              <select
                className="bhk-input"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value as Occupation)}
              >
                <option value="student">Student</option>
                <option value="working_professional">Working Professional</option>
                <option value="freelancer">Freelancer</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className="bhk-field">
              <span className="bhk-label">College or workplace</span>
              <input
                type="text"
                className="bhk-input"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g. Terna Engineering College"
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Preferred city</span>
              <input
                type="text"
                className="bhk-input"
                value={preferredCity}
                onChange={(e) => setPreferredCity(e.target.value)}
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Min budget (₹/mo)</span>
              <input
                type="number"
                className="bhk-input"
                min={1000}
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value)}
                placeholder="8000"
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Max budget (₹/mo)</span>
              <input
                type="number"
                className="bhk-input"
                min={1000}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="14000"
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Target move-in date</span>
              <input
                type="date"
                className="bhk-input"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
              />
            </label>
          </div>

          <div className="bhk-field">
            <span className="bhk-label">Preferred Navi Mumbai localities</span>
            <div className="bhk-chips-row" style={{ margin: '4px 0 0' }}>
              {NAVI_MUMBAI_LOCALITIES.map((loc) => {
                const selected = preferredLocalities.includes(loc.slug);
                return (
                  <button
                    key={loc.slug}
                    type="button"
                    className={`bhk-chip ${selected ? 'selected' : ''}`}
                    onClick={() => toggleLocality(loc.slug)}
                  >
                    {loc.name}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="bhk-field">
            <span className="bhk-label">Short introduction</span>
            <textarea
              className="bhk-prompt-box"
              style={{ minHeight: 84 }}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your routine, study/work hours, and what kind of flatmates you get along with..."
              maxLength={600}
            />
          </label>

          <div>
            <button type="submit" className="bhk-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>
      </div>

      {user.role === 'seeker' && habits && (
        <div className="bhk-card">
          <h2 style={{ marginTop: 0, fontSize: 18 }}>Lifestyle Habits &amp; Compatibility</h2>
          <p style={{ marginTop: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            Visible to flatmate discovery to calculate compatibility scores and explain how well
            you match.
          </p>
          {habitsStatus && <div className="bhk-alert bhk-alert-success">{habitsStatus}</div>}
          {habitsError && <div className="bhk-alert bhk-alert-error">{habitsError}</div>}
          <form onSubmit={handleSaveHabits} className="bhk-form">
            <div className="bhk-form-grid">
              <label className="bhk-field">
                <span className="bhk-label">Sleep schedule</span>
                <select
                  className="bhk-input"
                  value={habits.sleep_schedule}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      sleep_schedule: e.target.value as LifestylePreferences['sleep_schedule'],
                    })
                  }
                >
                  <option value="early_sleeper">Before 10:30 PM</option>
                  <option value="moderate">10:30 PM - 12:30 AM</option>
                  <option value="night_owl">After 12:30 AM</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Wake-up schedule</span>
                <select
                  className="bhk-input"
                  value={habits.wake_schedule}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      wake_schedule: e.target.value as LifestylePreferences['wake_schedule'],
                    })
                  }
                >
                  <option value="early_riser">Before 7:00 AM</option>
                  <option value="moderate">7:00 AM - 9:00 AM</option>
                  <option value="late_riser">After 9:00 AM</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Cleanliness (1 = relaxed, 5 = spotless)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="bhk-input"
                  value={habits.cleanliness_level}
                  onChange={(e) =>
                    setHabits({ ...habits, cleanliness_level: Number(e.target.value) })
                  }
                />
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Food preference</span>
                <select
                  className="bhk-input"
                  value={habits.food_preference}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      food_preference: e.target.value as LifestylePreferences['food_preference'],
                    })
                  }
                >
                  <option value="veg">Vegetarian</option>
                  <option value="non_veg">Non-Vegetarian</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="vegan">Vegan</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Smoking</span>
                <select
                  className="bhk-input"
                  value={habits.smoking}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      smoking: e.target.value as LifestylePreferences['smoking'],
                    })
                  }
                >
                  <option value="never">Non-smoker</option>
                  <option value="outside_only">Outside only</option>
                  <option value="occasionally">Occasionally</option>
                  <option value="regular">Regular</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Drinking</span>
                <select
                  className="bhk-input"
                  value={habits.drinking}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      drinking: e.target.value as LifestylePreferences['drinking'],
                    })
                  }
                >
                  <option value="never">Never</option>
                  <option value="occasionally">Occasionally</option>
                  <option value="regular">Regular</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Social lifestyle</span>
                <select
                  className="bhk-input"
                  value={habits.social_lifestyle}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      social_lifestyle: e.target.value as LifestylePreferences['social_lifestyle'],
                    })
                  }
                >
                  <option value="introvert">Quiet / Private</option>
                  <option value="balanced">Balanced</option>
                  <option value="extrovert">Social / Outgoing</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Guests policy</span>
                <select
                  className="bhk-input"
                  value={habits.guests_policy}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      guests_policy: e.target.value as LifestylePreferences['guests_policy'],
                    })
                  }
                >
                  <option value="no_guests">No guests</option>
                  <option value="rare_daytime">Rare daytime visits</option>
                  <option value="occasional">Occasional guests okay</option>
                  <option value="frequent">Frequent guests okay</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Work / study schedule</span>
                <select
                  className="bhk-input"
                  value={habits.work_study_schedule}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      work_study_schedule: e.target
                        .value as LifestylePreferences['work_study_schedule'],
                    })
                  }
                >
                  <option value="day_shift">Daytime office / college</option>
                  <option value="wfh_hybrid">WFH / Hybrid</option>
                  <option value="night_shift">Night shift</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Sharing expectation</span>
                <select
                  className="bhk-input"
                  value={habits.sharing_expectation}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      sharing_expectation: e.target
                        .value as LifestylePreferences['sharing_expectation'],
                    })
                  }
                >
                  <option value="private_room">Private room only</option>
                  <option value="shared_room">Open to shared room</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Noise tolerance (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="bhk-input"
                  value={habits.noise_tolerance}
                  onChange={(e) =>
                    setHabits({ ...habits, noise_tolerance: Number(e.target.value) })
                  }
                />
              </label>

              <label className="bhk-field">
                <span className="bhk-label">Privacy preference (1–5)</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="bhk-input"
                  value={habits.privacy_preference}
                  onChange={(e) =>
                    setHabits({ ...habits, privacy_preference: Number(e.target.value) })
                  }
                />
              </label>

              <label className="bhk-field">
                <span className="bhk-label">AC usage</span>
                <select
                  className="bhk-input"
                  value={habits.ac_usage}
                  onChange={(e) =>
                    setHabits({
                      ...habits,
                      ac_usage: e.target.value as LifestylePreferences['ac_usage'],
                    })
                  }
                >
                  <option value="rarely">Rarely / No AC</option>
                  <option value="night_only">Night only</option>
                  <option value="moderate">Moderate</option>
                  <option value="heavy">Most of the day</option>
                </select>
              </label>

              <label className="bhk-field" style={{ justifyContent: 'flex-end' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={habits.kitchen_veg_only}
                    onChange={(e) =>
                      setHabits({ ...habits, kitchen_veg_only: e.target.checked })
                    }
                  />
                  Prefer vegetarian-only kitchen
                </span>
              </label>
            </div>

            <div>
              <button type="submit" className="bhk-btn-primary" disabled={savingHabits}>
                {savingHabits ? 'Saving...' : 'Save lifestyle habits'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bhk-card">
        <div className="bhk-list-header" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: '0 0 2px', fontSize: 18 }}>Phone OTP Verification</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
              {user.phone_number
                ? `Registered number: ${user.phone_number}`
                : 'Add and save a phone number above first to verify via OTP.'}
            </p>
          </div>
          {user.phone_verified && (
            <span className="bhk-status-pill bhk-status-ok">✓ Phone verified</span>
          )}
        </div>
        {otpStatus && <div className="bhk-alert bhk-alert-success">{otpStatus}</div>}
        {otpError && <div className="bhk-alert bhk-alert-error">{otpError}</div>}
        {user.phone_number && !user.phone_verified && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="bhk-btn-outline"
              onClick={() => {
                setOtpError(null);
                setOtpStatus(null);
                void requestOtpChallenge({
                  target: user.phone_number || '',
                  purpose: 'phone_verify',
                })
                  .then((res) => {
                    setOtpRequested(true);
                    setOtpStatus(
                      res.dev_code
                        ? `OTP sent. Dev preview code: ${res.dev_code}`
                        : 'OTP challenge sent to your phone.'
                    );
                  })
                  .catch((err: Error) => setOtpError(err.message));
              }}
            >
              {otpRequested ? 'Resend OTP' : 'Send OTP'}
            </button>
            {otpRequested && (
              <>
                <input
                  type="text"
                  className="bhk-input"
                  style={{ width: 140 }}
                  placeholder="6-digit OTP"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
                <button
                  type="button"
                  className="bhk-btn-primary"
                  onClick={() => {
                    setOtpError(null);
                    void verifyOtpChallenge({
                      target: user.phone_number || '',
                      code: otpCode.trim(),
                      purpose: 'phone_verify',
                    })
                      .then(() => {
                        setUser({ ...user, phone_verified: true });
                        setOtpStatus('Phone number verified.');
                        setOtpRequested(false);
                      })
                      .catch((err: Error) => setOtpError(err.message));
                  }}
                >
                  Verify phone
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="bhk-card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Account Security</h2>
        {passwordStatus && <div className="bhk-alert bhk-alert-success">{passwordStatus}</div>}
        {passwordError && <div className="bhk-alert bhk-alert-error">{passwordError}</div>}
        <form onSubmit={handleChangePassword} className="bhk-form">
          <div className="bhk-form-grid">
            <label className="bhk-field">
              <span className="bhk-label">Current password</span>
              <input
                type="password"
                className="bhk-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </label>
            <label className="bhk-field">
              <span className="bhk-label">New password</span>
              <input
                type="password"
                className="bhk-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
          </div>
          <div>
            <button type="submit" className="bhk-btn-outline">
              Update password
            </button>
          </div>
        </form>
      </div>

      <div className="bhk-card">
        <div className="bhk-list-header" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            Notifications {unreadNotifs > 0 ? `(${unreadNotifs} unread)` : ''}
          </h2>
          {unreadNotifs > 0 && (
            <button
              type="button"
              className="bhk-btn-outline"
              onClick={() =>
                void markAllNotificationsRead().then(() => {
                  setUnreadNotifs(0);
                  setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
                })
              }
            >
              Mark all read
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)', fontSize: 13 }}>
            You&apos;re all caught up.
          </p>
        ) : (
          notifications.slice(0, 8).map((n) => (
            <div key={n.id} className="bhk-owner-listing-row">
              <div>
                <strong>{n.title}</strong>
                <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>{n.body}</div>
              </div>
              {!n.is_read && <span className="bhk-unread-badge">New</span>}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
