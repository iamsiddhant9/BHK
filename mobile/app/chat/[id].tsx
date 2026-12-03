import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchMessages,
  getWebSocketUrl,
  markConversationRead,
  sendMessageRest,
  type ChatMessage,
} from '../../src/api/messaging';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

export default function ChatRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let ws: WebSocket | null = null;

    fetchMessages(id)
      .then((msgs) => {
        if (!cancelled) {
          setMessages(msgs);
          void markConversationRead(id);
        }
      })
      .catch((err: Error) => setError(err.message));

    getWebSocketUrl(id).then((url) => {
      if (cancelled || !url) return;
      ws = new WebSocket(url);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as { type?: string; message?: ChatMessage };
          if (data.type === 'message' && data.message) {
            setMessages((prev) =>
              prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
            );
          }
        } catch {
          // Ignore malformed payload
        }
      };
    });

    return () => {
      cancelled = true;
      ws?.close();
    };
  }, [id]);

  const handleSend = async () => {
    if (!id || !draft.trim()) return;
    const body = draft.trim();
    setDraft('');
    try {
      const sent = await sendMessageRest(id, body);
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: bhkColors.textPrimary, fontWeight: '700' }}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Conversation</Text>
        <View style={{ width: 40 }} />
      </View>

      {error && <Text style={{ color: bhkColors.dangerText, paddingHorizontal: 16 }}>{error}</Text>}

      <ScrollView contentContainerStyle={styles.messages}>
        {messages.map((msg) => {
          const mine = msg.sender === user?.id;
          return (
            <View key={msg.id} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
              {!mine && <Text style={styles.sender}>{msg.sender_name}</Text>}
              <Text style={{ color: mine ? bhkColors.onPrimary : bhkColors.textPrimary }}>
                {msg.body}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a message..."
          placeholderTextColor={bhkColors.textSecondary}
        />
        <Pressable style={styles.sendBtn} onPress={() => void handleSend()}>
          <Text style={{ color: bhkColors.onPrimary, fontWeight: '700' }}>Send</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    backgroundColor: bhkColors.surface,
    borderBottomWidth: 1,
    borderColor: bhkColors.border,
  },
  title: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  messages: { padding: 14, gap: 8 },
  bubble: { maxWidth: '80%', padding: 11, borderRadius: 10 },
  mine: { alignSelf: 'flex-end', backgroundColor: bhkColors.primary },
  theirs: { alignSelf: 'flex-start', backgroundColor: bhkColors.surfaceMuted },
  sender: { fontSize: 11, fontWeight: '700', color: bhkColors.textPrimary, marginBottom: 2 },
  composer: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: bhkColors.surface,
    borderTopWidth: 1,
    borderColor: bhkColors.border,
  },
  input: {
    flex: 1,
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  sendBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
});
