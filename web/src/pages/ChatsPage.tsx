import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchMatches, type MatchItem } from '../api/flatmates';
import {
  blockUser,
  createGroup,
  fetchConversations,
  fetchGroupRecommendedProperties,
  fetchGroups,
  fetchMessages,
  getWebSocketUrl,
  inviteToGroup,
  joinGroup,
  markConversationRead,
  respondToGroup,
  sendMessageRest,
  type ChatMessage,
  type ConversationItem,
  type FlatGroupItem,
} from '../api/messaging';
import { formatBhkLabel, formatINR, type PropertyItem } from '../api/properties';
import { useAuth } from '../context/AuthContext';

const LOCALITY_OPTIONS = [
  { slug: 'nerul', name: 'Nerul' },
  { slug: 'seawoods', name: 'Seawoods' },
  { slug: 'kharghar', name: 'Kharghar' },
  { slug: 'cbd-belapur', name: 'CBD Belapur' },
  { slug: 'vashi', name: 'Vashi' },
  { slug: 'sanpada', name: 'Sanpada' },
  { slug: 'juinagar', name: 'Juinagar' },
];

export function ChatsPage({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (embedded ? searchParams.get('chatTab') : searchParams.get('tab')) === 'groups' ? 'groups' : 'chats';
  const [tab, setTab] = useState<'chats' | 'groups'>(initialTab);

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    searchParams.get('conversation')
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');

  const [groups, setGroups] = useState<FlatGroupItem[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [groupRecs, setGroupRecs] = useState<Record<string, PropertyItem[]>>({});
  const [groupName, setGroupName] = useState('');
  const [groupBhk, setGroupBhk] = useState('3bhk');
  const [groupSize, setGroupSize] = useState('3');
  const [groupBudget, setGroupBudget] = useState('30000');
  const [groupLocalities, setGroupLocalities] = useState<string[]>(['nerul']);
  const [groupPrivate, setGroupPrivate] = useState(true);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const convList = await fetchConversations();
      setConversations(convList);
      if (!selectedConvId && convList.length > 0) {
        setSelectedConvId(convList[0].id);
      }
      if (user?.role === 'seeker') {
        const [groupList, matchRes] = await Promise.all([fetchGroups(), fetchMatches()]);
        setGroups(groupList);
        setMatches(matchRes.results);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chats.');
    } finally {
      setLoading(false);
    }
  }, [selectedConvId, user?.role]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Load history + open real-time WebSocket when a conversation is selected
  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    fetchMessages(selectedConvId)
      .then((msgs) => {
        if (!cancelled) {
          setMessages(msgs);
          void markConversationRead(selectedConvId);
          setConversations((prev) =>
            prev.map((c) => (c.id === selectedConvId ? { ...c, unread_count: 0 } : c))
          );
        }
      })
      .catch(() => {});

    const wsUrl = getWebSocketUrl(selectedConvId);
    if (wsUrl && typeof WebSocket !== 'undefined') {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;
      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type?: string;
            message?: ChatMessage;
          };
          if (payload.type === 'message' && payload.message) {
            setMessages((prev) =>
              prev.some((m) => m.id === payload.message!.id)
                ? prev
                : [...prev, payload.message!]
            );
          }
        } catch {
          // Ignore malformed frame
        }
      };
      return () => {
        cancelled = true;
        ws.close();
        socketRef.current = null;
      };
    }

    return () => {
      cancelled = true;
    };
  }, [selectedConvId]);

  const selectedConv = conversations.find((c) => c.id === selectedConvId) || null;

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !draft.trim()) return;
    const text = draft.trim();
    setDraft('');
    setError(null);
    try {
      const sent = await sendMessageRest(selectedConvId, text);
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  const handleBlockPeer = async () => {
    if (!selectedConv?.peer_user_id) return;
    await blockUser(selectedConv.peer_user_id);
    setNotice('User blocked. Future messages are disabled.');
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError(null);
    try {
      const created = await createGroup({
        name: groupName.trim(),
        target_localities: groupLocalities,
        target_bhk: groupBhk,
        target_size: Number(groupSize) || 3,
        combined_budget_max: Number(groupBudget) || 30000,
        creator_budget_contribution: Math.round((Number(groupBudget) || 30000) / (Number(groupSize) || 3)),
        is_private: groupPrivate,
      });
      setGroups((prev) => [created, ...prev]);
      setGroupName('');
      setNotice(`Group "${created.name}" created with its group chat.`);
      const convList = await fetchConversations();
      setConversations(convList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group.');
    }
  };

  const openConversationTab = (convId: string) => {
    setSelectedConvId(convId);
    setTab('chats');
    setSearchParams(embedded ? { tab: 'chats', conversation: convId } : { conversation: convId });
  };

  const loadGroupProperties = async (groupId: string) => {
    const props = await fetchGroupRecommendedProperties(groupId);
    setGroupRecs((prev) => ({ ...prev, [groupId]: props }));
  };

  return (
    <section className="bhk-stack">
      <div className="bhk-list-header">
        {!embedded && (
          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Chats &amp; Groups</h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
              Real-time conversations with matched flatmates, groups, and property owners.
            </p>
          </div>
        )}

        <div className="bhk-inline-badges">
          <button
            type="button"
            className={`bhk-chip ${tab === 'chats' ? 'selected' : ''}`}
            onClick={() => setTab('chats')}
          >
            Messages ({conversations.length})
          </button>
          {user?.role === 'seeker' && (
            <button
              type="button"
              className={`bhk-chip ${tab === 'groups' ? 'selected' : ''}`}
              onClick={() => setTab('groups')}
            >
              Groups ({groups.length})
            </button>
          )}
        </div>
      </div>

      {notice && <div className="bhk-alert bhk-alert-success">{notice}</div>}
      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      {loading ? (
        <div className="bhk-card">
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>Loading conversations...</p>
        </div>
      ) : tab === 'chats' ? (
        conversations.length === 0 ? (
          <div className="bhk-card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>No conversations yet</h2>
            <p style={{ color: 'var(--bhk-text-secondary)' }}>
              Enquire on a flat, match with a flatmate, or form a group to start chatting.
            </p>
            <div className="bhk-inline-badges">
              <Link to="/flats" className="bhk-btn-primary">
                Browse flats
              </Link>
              {user?.role === 'seeker' && (
                <Link to="/matches" className="bhk-btn-outline">
                  Discover flatmates
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="bhk-chat-layout">
            <aside className="bhk-card bhk-conv-list">
              {conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  className={`bhk-conv-item ${conv.id === selectedConvId ? 'active' : ''}`}
                  onClick={() => openConversationTab(conv.id)}
                >
                  <div className="bhk-conv-title-row">
                    <strong>{conv.title}</strong>
                    {conv.unread_count > 0 && (
                      <span className="bhk-unread-badge">{conv.unread_count}</span>
                    )}
                  </div>
                  <div className="bhk-conv-sub">{conv.subtitle}</div>
                  {conv.last_message && (
                    <div className="bhk-conv-preview">{conv.last_message.body}</div>
                  )}
                </button>
              ))}
            </aside>

            <div className="bhk-card bhk-chat-panel">
              {selectedConv ? (
                <>
                  <div className="bhk-chat-header">
                    <div>
                      <strong style={{ fontSize: 16 }}>{selectedConv.title}</strong>
                      <div style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                        {selectedConv.subtitle}
                      </div>
                    </div>
                    {selectedConv.peer_user_id && (
                      <button
                        type="button"
                        className="bhk-btn-outline"
                        onClick={() => void handleBlockPeer()}
                      >
                        Block user
                      </button>
                    )}
                  </div>

                  <div className="bhk-chat-messages">
                    {messages.length === 0 ? (
                      <p style={{ color: 'var(--bhk-text-secondary)', fontSize: 13 }}>
                        Say hello to start the conversation.
                      </p>
                    ) : (
                      messages.map((msg) => {
                        const mine = msg.sender === user?.id;
                        return (
                          <div
                            key={msg.id}
                            className={`bhk-msg-bubble ${mine ? 'mine' : 'theirs'}`}
                          >
                            {!mine && (
                              <div className="bhk-msg-sender">{msg.sender_name}</div>
                            )}
                            <div>{msg.body}</div>
                            <div className="bhk-msg-meta">
                              {new Date(msg.created_at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              {mine ? (msg.is_read ? ' · Read' : ' · Sent') : ''}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleSendMessage} className="bhk-chat-composer">
                    <input
                      type="text"
                      className="bhk-input"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message..."
                    />
                    <button type="submit" className="bhk-btn-primary">
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <p style={{ color: 'var(--bhk-text-secondary)' }}>Select a conversation.</p>
              )}
            </div>
          </div>
        )
      ) : (
        <div className="bhk-stack">
          <div className="bhk-card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Form a flatmate group</h2>
            <form onSubmit={handleCreateGroup} className="bhk-form">
              <div className="bhk-form-grid">
                <label className="bhk-field">
                  <span className="bhk-label">Group name</span>
                  <input
                    type="text"
                    className="bhk-input"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="e.g. Nerul 3BHK Trio"
                    required
                  />
                </label>

                <label className="bhk-field">
                  <span className="bhk-label">Target BHK</span>
                  <select
                    className="bhk-input"
                    value={groupBhk}
                    onChange={(e) => setGroupBhk(e.target.value)}
                  >
                    <option value="2bhk">2 BHK</option>
                    <option value="3bhk">3 BHK</option>
                    <option value="4bhk_plus">4+ BHK</option>
                  </select>
                </label>

                <label className="bhk-field">
                  <span className="bhk-label">Target members</span>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    className="bhk-input"
                    value={groupSize}
                    onChange={(e) => setGroupSize(e.target.value)}
                  />
                </label>

                <label className="bhk-field">
                  <span className="bhk-label">Combined budget (₹/mo)</span>
                  <input
                    type="number"
                    min={5000}
                    className="bhk-input"
                    value={groupBudget}
                    onChange={(e) => setGroupBudget(e.target.value)}
                  />
                </label>
              </div>

              <div className="bhk-field">
                <span className="bhk-label">Target localities</span>
                <div className="bhk-chips-row" style={{ margin: 0 }}>
                  {LOCALITY_OPTIONS.map((loc) => {
                    const selected = groupLocalities.includes(loc.slug);
                    return (
                      <button
                        key={loc.slug}
                        type="button"
                        className={`bhk-chip ${selected ? 'selected' : ''}`}
                        onClick={() =>
                          setGroupLocalities((prev) =>
                            prev.includes(loc.slug)
                              ? prev.filter((x) => x !== loc.slug)
                              : [...prev, loc.slug]
                          )
                        }
                      >
                        {loc.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={groupPrivate}
                  onChange={(e) => setGroupPrivate(e.target.checked)}
                />
                Private invite-only group
              </label>

              <div>
                <button type="submit" className="bhk-btn-primary">
                  Create group
                </button>
              </div>
            </form>
          </div>

          {groups.map((grp) => (
            <div key={grp.id} className="bhk-card bhk-form">
              <div className="bhk-list-header">
                <div>
                  <h3 style={{ margin: '0 0 2px', fontSize: 17 }}>{grp.name}</h3>
                  <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
                    {formatBhkLabel(grp.target_bhk)} · {grp.active_member_count}/{grp.target_size}{' '}
                    members · Combined budget {formatINR(grp.combined_budget_max)}/mo
                  </div>
                </div>
                <span className="bhk-tag-warm">{grp.is_private ? 'Private' : 'Open'}</span>
              </div>

              <div className="bhk-chips-row" style={{ margin: 0 }}>
                {grp.memberships.map((m) => (
                  <span key={m.id} className="bhk-tag-warm">
                    {m.full_name} ({m.status})
                  </span>
                ))}
              </div>

              <div className="bhk-inline-badges">
                {grp.my_membership_status === 'invited' && (
                  <button
                    type="button"
                    className="bhk-btn-primary"
                    onClick={() =>
                      void respondToGroup(grp.id, { action: 'accept' }).then((updated) =>
                        setGroups((prev) => prev.map((g) => (g.id === grp.id ? updated : g)))
                      )
                    }
                  >
                    Accept invite
                  </button>
                )}
                {!grp.my_membership_status && !grp.is_private && (
                  <button
                    type="button"
                    className="bhk-btn-primary"
                    onClick={() =>
                      void joinGroup(grp.id).then((updated) =>
                        setGroups((prev) => prev.map((g) => (g.id === grp.id ? updated : g)))
                      )
                    }
                  >
                    Request to join
                  </button>
                )}
                {grp.my_membership_status === 'active' && (
                  <>
                    {grp.conversation_id && (
                      <button
                        type="button"
                        className="bhk-btn-primary"
                        onClick={() => openConversationTab(grp.conversation_id!)}
                      >
                        Open group chat
                      </button>
                    )}
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() => void loadGroupProperties(grp.id)}
                    >
                      Find suitable flats
                    </button>
                  </>
                )}
              </div>

              {grp.my_membership_status === 'active' && matches.length > 0 && (
                <div className="bhk-inline-badges">
                  <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                    Invite a match:
                  </span>
                  {matches.map((m) => (
                    <button
                      key={m.match_id}
                      type="button"
                      className="bhk-chip"
                      onClick={() =>
                        void inviteToGroup(grp.id, m.user.id).then((updated) =>
                          setGroups((prev) => prev.map((g) => (g.id === grp.id ? updated : g)))
                        )
                      }
                    >
                      + {m.user.full_name}
                    </button>
                  ))}
                </div>
              )}

              {groupRecs[grp.id] && (
                <div style={{ fontSize: 13 }}>
                  <strong>Suitable flats ({groupRecs[grp.id].length}):</strong>{' '}
                  {groupRecs[grp.id].length === 0 ? (
                    <span style={{ color: 'var(--bhk-text-secondary)' }}>
                      No active flats match this group&apos;s criteria yet.
                    </span>
                  ) : (
                    groupRecs[grp.id].map((p) => (
                      <div key={p.id} style={{ marginTop: 4 }}>
                        <Link to={`/flats/${p.id}`} style={{ fontWeight: 600 }}>
                          {p.title}
                        </Link>{' '}
                        — {formatINR(p.monthly_rent)}/mo
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
