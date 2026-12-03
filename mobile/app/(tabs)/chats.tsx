import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  createGroup,
  fetchConversations,
  fetchGroups,
  respondToGroup,
  type ConversationItem,
  type FlatGroupItem,
} from '../../src/api/messaging';
import { formatBhkLabel, formatINR } from '../../src/api/properties';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

export default function ChatsScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [tab, setTab] = useState<'chats' | 'groups'>('chats');
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [groups, setGroups] = useState<FlatGroupItem[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupBudget, setGroupBudget] = useState('30000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const convs = await fetchConversations();
      setConversations(convs);
      if (user.role === 'seeker') {
        const grp = await fetchGroups();
        setGroups(grp);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chats.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!user) {
    return (
      <SafeAreaView edges={['top']} style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Chats &amp; Groups</Text>
          <Text style={styles.subtitle}>
            Sign in to message matched flatmates, groups, and verified property owners.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/auth')}>
            <Text style={styles.primaryBtnText}>Sign in to continue</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const handleCreateGroup = async () => {
    if (!groupName.trim()) return;
    try {
      const created = await createGroup({
        name: groupName.trim(),
        target_localities: ['nerul'],
        target_bhk: '3bhk',
        target_size: 3,
        combined_budget_max: Number(groupBudget) || 30000,
      });
      setGroups((prev) => [created, ...prev]);
      setGroupName('');
      void loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group.');
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Chats &amp; Groups</Text>

        <View style={styles.tabRow}>
          <Pressable
            style={[styles.tabPill, tab === 'chats' && styles.tabPillActive]}
            onPress={() => setTab('chats')}
          >
            <Text style={[styles.tabText, tab === 'chats' && styles.tabTextActive]}>
              Messages ({conversations.length})
            </Text>
          </Pressable>
          {user.role === 'seeker' && (
            <Pressable
              style={[styles.tabPill, tab === 'groups' && styles.tabPillActive]}
              onPress={() => setTab('groups')}
            >
              <Text style={[styles.tabText, tab === 'groups' && styles.tabTextActive]}>
                Groups ({groups.length})
              </Text>
            </Pressable>
          )}
        </View>

        {error && <Text style={{ color: bhkColors.dangerText }}>{error}</Text>}

        {loading ? (
          <ActivityIndicator color={bhkColors.primary} style={{ marginTop: 20 }} />
        ) : tab === 'chats' ? (
          conversations.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.subtitle}>
                No conversations yet. Enquire on a flat or match with a flatmate to start chatting.
              </Text>
            </View>
          ) : (
            conversations.map((conv) => (
              <Pressable
                key={conv.id}
                style={styles.card}
                onPress={() => router.push(`/chat/${conv.id}`)}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.convTitle}>{conv.title}</Text>
                  {conv.unread_count > 0 && (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadText}>{conv.unread_count}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.subtitle}>{conv.subtitle}</Text>
                {conv.last_message && (
                  <Text numberOfLines={1} style={styles.preview}>
                    {conv.last_message.body}
                  </Text>
                )}
              </Pressable>
            ))
          )
        ) : (
          <View style={{ gap: 12 }}>
            <View style={styles.card}>
              <Text style={styles.convTitle}>Create a flatmate group</Text>
              <TextInput
                style={styles.input}
                placeholder="Group name (e.g. Nerul 3BHK Trio)"
                placeholderTextColor={bhkColors.textSecondary}
                value={groupName}
                onChangeText={setGroupName}
              />
              <TextInput
                style={styles.input}
                placeholder="Combined budget (INR)"
                placeholderTextColor={bhkColors.textSecondary}
                value={groupBudget}
                onChangeText={setGroupBudget}
                keyboardType="number-pad"
              />
              <Pressable style={styles.primaryBtn} onPress={() => void handleCreateGroup()}>
                <Text style={styles.primaryBtnText}>Create group</Text>
              </Pressable>
            </View>

            {groups.map((grp) => (
              <View key={grp.id} style={styles.card}>
                <Text style={styles.convTitle}>{grp.name}</Text>
                <Text style={styles.subtitle}>
                  {formatBhkLabel(grp.target_bhk)} · {grp.active_member_count}/{grp.target_size}{' '}
                  members · {formatINR(grp.combined_budget_max)}/mo
                </Text>
                {grp.my_membership_status === 'invited' && (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() =>
                      void respondToGroup(grp.id, 'accept').then(() => void loadData())
                    }
                  >
                    <Text style={styles.primaryBtnText}>Accept invite</Text>
                  </Pressable>
                )}
                {grp.my_membership_status === 'active' && grp.conversation_id && (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => router.push(`/chat/${grp.conversation_id}`)}
                  >
                    <Text style={styles.primaryBtnText}>Open group chat</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: bhkColors.canvas },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', color: bhkColors.textPrimary },
  subtitle: { fontSize: 13, color: bhkColors.textSecondary },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabPill: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 12,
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
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  convTitle: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  preview: { fontSize: 13, color: bhkColors.textPrimary, marginTop: 2 },
  unreadBadge: {
    backgroundColor: bhkColors.primary,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  unreadText: { color: bhkColors.onPrimary, fontSize: 11, fontWeight: '700' },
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
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 13 },
});
