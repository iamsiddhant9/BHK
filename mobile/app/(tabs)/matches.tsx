import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  discoverFlatmates,
  fetchFlatmateRequests,
  fetchMatches,
  respondToFlatmateRequest,
  sendFlatmateInterest,
  type FlatmateRequestItem,
  type MatchItem,
  type SeekerCard,
} from '../../src/api/flatmates';
import { openMatchConversation } from '../../src/api/messaging';
import { formatINR } from '../../src/api/properties';
import { ChatsWorkspace } from '../../src/components/ChatsWorkspace';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

type TabKey = 'discover' | 'requests' | 'matches' | 'chats';

export default function MatchesScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [tab, setTab] = useState<TabKey>('discover');
  const [candidates, setCandidates] = useState<SeekerCard[]>([]);
  const [incoming, setIncoming] = useState<FlatmateRequestItem[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [showBio, setShowBio] = useState(false);

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'seeker') return;
    setLoading(true);
    setError(null);
    try {
      const [disc, reqs, matchRes] = await Promise.all([
        discoverFlatmates(),
        fetchFlatmateRequests(),
        fetchMatches(),
      ]);
      setCandidates(disc.results);
      setIncoming(reqs.incoming);
      setMatches(matchRes.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load flatmates.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!user) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Compatible flatmates</Text>
          <Text style={styles.subtitle}>
            Sign in as a flat seeker to discover compatible flatmates and mutual matches.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/auth')}>
            <Text style={styles.primaryBtnText}>Sign in to continue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (user.role !== 'seeker') {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Flatmate Discovery</Text>
          <Text style={styles.subtitle}>
            Flatmate discovery is available for Flat Seeker accounts.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const current = candidates[0] || null;

  const handleInterest = async (action: 'like' | 'pass') => {
    if (!current) return;
    setNotice(null);
    try {
      const res = await sendFlatmateInterest(current.id, action);
      setCandidates((prev) => prev.slice(1));
      setShowBio(false);
      if (res.matched) {
        setNotice(`You and ${current.full_name} matched!`);
        const m = await fetchMatches();
        setMatches(m.results);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send interest.');
    }
  };

  const handleRespond = async (interestId: string, action: 'accept' | 'reject') => {
    const res = await respondToFlatmateRequest(interestId, action);
    setIncoming((prev) => prev.filter((r) => r.interest_id !== interestId));
    if (res.matched) {
      setNotice('Match confirmed!');
      const m = await fetchMatches();
      setMatches(m.results);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.title}>Flatmates &amp; Chats</Text>
            <Text style={styles.subtitle}>
              Habit-matched flatmates, matches, and chats in one place.
            </Text>
          </View>
          {tab === 'discover' && candidates.length > 0 && (
            <Text style={styles.counter}>1 of {candidates.length} flatmates</Text>
          )}
        </View>

        <View style={styles.tabRow}>
          {(['discover', 'requests', 'matches', 'chats'] as TabKey[]).map((key) => {
            const active = tab === key;
            const labels: Record<TabKey, string> = {
              discover: `Discover (${candidates.length})`,
              requests: `Requests (${incoming.length})`,
              matches: `Matches (${matches.length})`,
              chats: 'Chats',
            };
            return (
              <Pressable
                key={key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {labels[key]}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            style={styles.tabPill}
            onPress={() => router.push('/(tabs)/profile')}
          >
            <Text style={styles.tabText}>Edit habits in Profile →</Text>
          </Pressable>
        </View>

        {user.profile.gender === 'female' && (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>
              Female-only mode active: showing only female flatmates &amp; matches.
            </Text>
          </View>
        )}

        {notice && (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {tab === 'chats' ? (
          <ChatsWorkspace />
        ) : loading ? (
          <ActivityIndicator color={bhkColors.primary} style={{ marginTop: 24 }} />
        ) : tab === 'discover' ? (
          current ? (
            <View style={styles.spotlightCard}>
              <View style={styles.mediaBox}>
                {current.avatar_url ? (
                  <Image source={{ uri: current.avatar_url }} style={styles.photo} />
                ) : (
                  <View style={styles.photoFallback}>
                    <Text style={styles.photoInitial}>
                      {current.full_name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View style={styles.compatPill}>
                  <Text style={styles.compatText}>
                    {current.compatibility.score}% compatible
                  </Text>
                </View>
              </View>

              <View style={styles.cardBody}>
                <View style={styles.headerRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nameText}>
                      {current.full_name}
                      {current.age ? `, ${current.age}` : ''}
                    </Text>
                    <Text style={styles.subtitle}>
                      {current.organization_name || current.occupation}
                    </Text>
                  </View>
                  <Text style={styles.budgetText}>
                    {current.monthly_budget_max
                      ? `${formatINR(current.monthly_budget_max)}/mo`
                      : 'Flexible'}
                  </Text>
                </View>

                {current.lifestyle_tags.length > 0 && (
                  <View style={styles.tagsRow}>
                    {current.lifestyle_tags.map((tag) => (
                      <View key={tag} style={styles.tagPill}>
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={styles.whyBox}>
                  <Text style={styles.whyTitle}>Why you match</Text>
                  {current.compatibility.why_you_match.map((reason) => (
                    <Text key={reason} style={styles.whyItem}>
                      ✓ {reason}
                    </Text>
                  ))}
                  {current.compatibility.potential_differences.length > 0 && (
                    <Text style={styles.diffText}>
                      Note: {current.compatibility.potential_differences.join(' · ')}
                    </Text>
                  )}
                </View>

                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.outlineBtn}
                    onPress={() => void handleInterest('pass')}
                  >
                    <Text style={styles.outlineBtnText}>Pass</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.primaryBtn, { flex: 1 }]}
                    onPress={() => void handleInterest('like')}
                  >
                    <Text style={styles.primaryBtnText}>Interested</Text>
                  </Pressable>
                </View>

                <Pressable onPress={() => setShowBio((v) => !v)} style={{ alignItems: 'center' }}>
                  <Text style={styles.viewProfileText}>
                    {showBio ? 'Hide profile' : 'View profile'}
                  </Text>
                </Pressable>

                {showBio && (
                  <Text style={styles.subtitle}>{current.bio || 'No bio added yet.'}</Text>
                )}
              </View>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.nameText}>No more profiles right now</Text>
              <Text style={styles.subtitle}>
                You&apos;ve reviewed all current flatmate profiles.
              </Text>
            </View>
          )
        ) : tab === 'requests' ? (
          <View style={styles.card}>
            <Text style={styles.nameText}>Incoming requests ({incoming.length})</Text>
            {incoming.length === 0 ? (
              <Text style={styles.subtitle}>No pending requests.</Text>
            ) : (
              incoming.map((req) => (
                <View key={req.interest_id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nameText}>
                      {req.user.full_name} · {req.user.compatibility.score}%
                    </Text>
                    <Text style={styles.subtitle}>
                      {req.user.compatibility.why_you_match.slice(0, 2).join(', ')}
                    </Text>
                  </View>
                  <View style={styles.actionRow}>
                    <Pressable
                      style={styles.outlineBtn}
                      onPress={() => void handleRespond(req.interest_id, 'reject')}
                    >
                      <Text style={styles.outlineBtnText}>Decline</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.primaryBtn, { paddingHorizontal: 14 }]}
                      onPress={() => void handleRespond(req.interest_id, 'accept')}
                    >
                      <Text style={styles.primaryBtnText}>Accept</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.nameText}>Mutual matches ({matches.length})</Text>
            {matches.length === 0 ? (
              <Text style={styles.subtitle}>No matches yet.</Text>
            ) : (
              matches.map((m) => (
                <View key={m.match_id} style={styles.listRow}>
                  <Text style={styles.nameText}>{m.user.full_name}</Text>
                  <Pressable
                    style={[styles.primaryBtn, { paddingHorizontal: 14, paddingVertical: 7 }]}
                    onPress={() =>
                      void openMatchConversation(m.user.id).then((conv) =>
                        router.push(`/chat/${conv.id}`)
                      )
                    }
                  >
                    <Text style={styles.primaryBtnText}>
                      Chat ({m.user.compatibility.score}%)
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: bhkColors.canvas },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  title: { fontSize: 22, fontWeight: '700', color: bhkColors.textPrimary },
  subtitle: { fontSize: 13, color: bhkColors.textSecondary },
  counter: { fontSize: 12, color: bhkColors.textSecondary },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabPill: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 6,
  },
  tabPillActive: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  tabText: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
  tabTextActive: { color: bhkColors.onPrimary },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 16,
    gap: 10,
    margin: 12,
  },
  spotlightCard: {
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    overflow: 'hidden',
  },
  mediaBox: { height: 220, backgroundColor: bhkColors.surfaceMuted, position: 'relative' },
  photo: { width: '100%', height: '100%' },
  photoFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoInitial: { fontSize: 56, fontWeight: '700', color: bhkColors.textPrimary },
  compatPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: bhkColors.surfaceCard,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: bhkColors.border,
  },
  compatText: { fontSize: 12, fontWeight: '700', color: bhkColors.textPrimary },
  cardBody: { padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  nameText: { fontSize: 17, fontWeight: '700', color: bhkColors.textPrimary },
  budgetText: { fontSize: 15, fontWeight: '700', color: bhkColors.textPrimary },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagPill: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tagText: { fontSize: 11, fontWeight: '500', color: bhkColors.textPrimary },
  whyBox: { backgroundColor: bhkColors.calloutMatch, borderRadius: 8, padding: 12, gap: 4 },
  whyTitle: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary, marginBottom: 2 },
  whyItem: { fontSize: 12, color: bhkColors.textPrimary },
  diffText: { fontSize: 11, color: bhkColors.textSecondary, marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 13 },
  viewProfileText: { color: bhkColors.textPrimary, fontWeight: '700', fontSize: 13 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 10,
  },
  noticeBanner: { backgroundColor: bhkColors.verifiedBg, borderRadius: 10, padding: 8 },
  noticeText: { color: bhkColors.verifiedText, fontSize: 12, fontWeight: '600' },
  errorBanner: { backgroundColor: bhkColors.dangerBg, borderRadius: 10, padding: 8 },
  errorText: { color: bhkColors.dangerText, fontSize: 12, fontWeight: '600' },
});
