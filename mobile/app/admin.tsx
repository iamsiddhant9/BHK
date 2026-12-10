import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchAdminActivity,
  fetchAdminReports,
  fetchAdminUsers,
  fetchAdminVerifications,
  resolveAdminReport,
  reviewVerification,
  type AdminActivitySummary,
  type AdminUserItem,
  type ReportItem,
  type VerificationItem,
} from '../src/api/moderation';
import { bhkColors } from '../src/theme/tokens';

export default function AdminModerationScreen() {
  const router = useRouter();
  const [activity, setActivity] = useState<AdminActivitySummary | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [act, usr, vers, reps] = await Promise.all([
        fetchAdminActivity(),
        fetchAdminUsers(),
        fetchAdminVerifications(),
        fetchAdminReports(),
      ]);
      setActivity(act);
      setUsers(usr);
      setVerifications(vers);
      setReports(reps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin access required.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const handleVerify = async (id: string, action: 'approve' | 'reject') => {
    try {
      const updated = await reviewVerification(
        id,
        action,
        action === 'reject' ? 'Insufficient ownership documentation.' : ''
      );
      setVerifications((prev) => prev.map((v) => (v.id === id ? updated : v)));
      void fetchAdminActivity().then(setActivity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not review verification.');
    }
  };

  const handleResolveReport = async (
    id: string,
    action: 'remove_property' | 'dismiss'
  ) => {
    try {
      const updated = await resolveAdminReport(id, {
        status: action === 'dismiss' ? 'dismissed' : 'resolved_action_taken',
        resolution_notes:
          action === 'dismiss' ? 'Reviewed and dismissed.' : 'Removed flagged property.',
        remove_property: action === 'remove_property',
      });
      setReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
      void fetchAdminActivity().then(setActivity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve report.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: bhkColors.textPrimary, fontWeight: '700' }}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Moderation &amp; Verification</Text>
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator color={bhkColors.primary} style={{ marginTop: 24 }} />
        ) : (
          <>
            {activity && (
              <View style={styles.card}>
                <Text style={styles.heading}>Site Visitors &amp; Snapshot</Text>
                <Text style={styles.itemTitle}>
                  {activity.all_time_visitors ?? 0} people visited · {activity.total_page_views ?? 0}{' '}
                  page views
                </Text>
                <Text style={styles.sub}>
                  {activity.signed_in_accounts ?? 0} signed in · {activity.total_users} total
                  accounts
                </Text>
                <Text style={styles.sub}>
                  {activity.active_properties} active listings · {activity.verified_properties}{' '}
                  verified · {activity.pending_verifications} pending reviews
                </Text>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.heading}>Sign-In Accounts ({users.length})</Text>
              {users.length === 0 ? (
                <Text style={styles.sub}>No accounts found.</Text>
              ) : (
                users.slice(0, 20).map((u) => (
                  <View key={u.id} style={styles.rowItem}>
                    <Text style={styles.itemTitle}>
                      {u.full_name} · {u.role}
                    </Text>
                    <Text style={styles.sub}>
                      {u.email} · {u.auth_method || 'Password'}
                    </Text>
                    <Text style={styles.sub}>
                      {u.last_login
                        ? `Last sign-in: ${new Date(u.last_login).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}`
                        : 'Not signed in yet'}{' '}
                      · {u.total_visits} visits
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>Verification Queue ({verifications.length})</Text>
              {verifications.length === 0 ? (
                <Text style={styles.sub}>No verification requests pending.</Text>
              ) : (
                verifications.map((ver) => (
                  <View key={ver.id} style={styles.rowItem}>
                    <Text style={styles.itemTitle}>
                      {ver.property_title} · {ver.status}
                    </Text>
                    <Text style={styles.sub}>
                      {ver.requested_by_email} · {ver.evidence_notes || ver.verification_type}
                    </Text>
                    {ver.status === 'pending' && (
                      <View style={styles.btnRow}>
                        <Pressable
                          style={[styles.primaryBtn, { flex: 1 }]}
                          onPress={() => void handleVerify(ver.id, 'approve')}
                        >
                          <Text style={styles.primaryBtnText}>Approve</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.outlineBtn, { flex: 1 }]}
                          onPress={() => void handleVerify(ver.id, 'reject')}
                        >
                          <Text style={styles.outlineBtnText}>Reject</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                ))
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.heading}>Reports ({reports.length})</Text>
              {reports.length === 0 ? (
                <Text style={styles.sub}>No open reports.</Text>
              ) : (
                reports.map((rep) => (
                  <View key={rep.id} style={styles.rowItem}>
                    <Text style={styles.itemTitle}>
                      {rep.target_summary || rep.target_type} · {rep.status}
                    </Text>
                    <Text style={styles.sub}>
                      {rep.reason} · {rep.reporter_email}
                    </Text>
                    {(rep.status === 'open' || rep.status === 'under_review') && (
                      <View style={styles.btnRow}>
                        {rep.target_type === 'property' && (
                          <Pressable
                            style={[styles.primaryBtn, { flex: 1 }]}
                            onPress={() => void handleResolveReport(rep.id, 'remove_property')}
                          >
                            <Text style={styles.primaryBtnText}>Remove flat</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={[styles.outlineBtn, { flex: 1 }]}
                          onPress={() => void handleResolveReport(rep.id, 'dismiss')}
                        >
                          <Text style={styles.outlineBtnText}>Dismiss</Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', color: bhkColors.textPrimary },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 14,
    gap: 10,
  },
  heading: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  itemTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  sub: { fontSize: 12, color: bhkColors.textSecondary },
  rowItem: {
    borderTopWidth: 1,
    borderColor: bhkColors.border,
    paddingTop: 10,
    gap: 6,
  },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 13 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  outlineBtnText: { color: bhkColors.textPrimary, fontWeight: '600', fontSize: 13 },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 8, padding: 10 },
  errorText: { color: bhkColors.dangerText, fontSize: 13 },
});
