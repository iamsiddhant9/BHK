import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { openMatchConversation } from '../api/messaging';
import {
  discoverFlatmates,
  fetchFlatmateRequests,
  fetchMatches,
  respondToFlatmateRequest,
  sendFlatmateInterest,
  unmatchFlatmate,
  type FlatmateRequestItem,
  type MatchItem,
  type SeekerCard,
} from '../api/flatmates';
import { formatINR } from '../api/properties';
import { useAuth } from '../context/AuthContext';
import { ChatsPage } from './ChatsPage';

type TabKey = 'discover' | 'requests' | 'matches' | 'chats';

function formatLocalityList(slugs: string[]): string {
  if (!slugs.length) return 'Navi Mumbai';
  return slugs
    .map((s) =>
      s
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    )
    .join(', ');
}

export function MatchesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const resolvedTab: TabKey =
    paramTab === 'requests' || paramTab === 'matches' || paramTab === 'chats'
      ? paramTab
      : searchParams.get('conversation')
        ? 'chats'
        : 'discover';
  const [tab, setTab] = useState<TabKey>(resolvedTab);
  const [candidates, setCandidates] = useState<SeekerCard[]>([]);
  const [incoming, setIncoming] = useState<FlatmateRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<FlatmateRequestItem[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [expandedProfile, setExpandedProfile] = useState<SeekerCard | null>(null);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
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
      setOutgoing(reqs.outgoing);
      setMatches(matchRes.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load flatmate discovery.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setTab(resolvedTab);
  }, [resolvedTab]);

  const selectTab = (next: TabKey) => {
    setTab(next);
    if (next === 'discover') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: next });
    }
  };

  const currentCandidate = candidates[0] || null;

  const handleInterest = async (action: 'like' | 'pass') => {
    if (!currentCandidate) return;
    setError(null);
    setNotice(null);
    try {
      const res = await sendFlatmateInterest(currentCandidate.id, action);
      setCandidates((prev) => prev.slice(1));
      setExpandedProfile(null);
      if (res.matched) {
        setNotice(`You and ${currentCandidate.full_name} matched!`);
        const matchRes = await fetchMatches();
        setMatches(matchRes.results);
      } else if (action === 'like') {
        const reqs = await fetchFlatmateRequests();
        setOutgoing(reqs.outgoing);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleRespond = async (interestId: string, action: 'accept' | 'reject') => {
    setError(null);
    try {
      const res = await respondToFlatmateRequest(interestId, action);
      setIncoming((prev) => prev.filter((r) => r.interest_id !== interestId));
      if (res.matched) {
        setNotice('Match confirmed! Open the Chats tab to start messaging.');
        const matchRes = await fetchMatches();
        setMatches(matchRes.results);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond to request.');
    }
  };

  const handleUnmatch = async (matchId: number) => {
    await unmatchFlatmate(matchId);
    setMatches((prev) => prev.filter((m) => m.match_id !== matchId));
  };

  return (
    <section className="bhk-stack">
      <div className="bhk-list-header">
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>Flatmates &amp; Chats</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            Habit-matched flatmates, requests, mutual matches, and group chats in one place.
          </p>
        </div>
        {tab === 'discover' && candidates.length > 0 && (
          <span style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            1 of {candidates.length} {candidates.length === 1 ? 'flatmate' : 'flatmates'}
          </span>
        )}
      </div>

      <div className="bhk-chips-row" style={{ margin: 0 }}>
        <button
          type="button"
          className={`bhk-chip ${tab === 'discover' ? 'selected' : ''}`}
          onClick={() => selectTab('discover')}
        >
          Discover ({candidates.length})
        </button>
        <button
          type="button"
          className={`bhk-chip ${tab === 'requests' ? 'selected' : ''}`}
          onClick={() => selectTab('requests')}
        >
          Requests ({incoming.length})
        </button>
        <button
          type="button"
          className={`bhk-chip ${tab === 'matches' ? 'selected' : ''}`}
          onClick={() => selectTab('matches')}
        >
          Matches ({matches.length})
        </button>
        <button
          type="button"
          className={`bhk-chip ${tab === 'chats' ? 'selected' : ''}`}
          onClick={() => selectTab('chats')}
        >
          Chats
        </button>
        <Link to="/profile" className="bhk-chip">
          Edit habits in Profile →
        </Link>
      </div>

      {user?.profile.gender === 'female' && (
        <div className="bhk-alert bhk-alert-success" style={{ marginBottom: 0 }}>
          Female-only safety mode active: you only discover and match with verified &amp; female flatmates.
        </div>
      )}
      {user && (!user.profile.gender || user.profile.gender === 'unspecified') && (
        <div className="bhk-alert" style={{ backgroundColor: 'var(--bhk-chip-warm)', marginBottom: 0 }}>
          Set your gender in <Link to="/profile"><strong>Profile</strong></Link> to unlock accurate gender-safe flatmate matching (females see only females).
        </div>
      )}

      {notice && <div className="bhk-alert bhk-alert-success">{notice}</div>}
      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      {tab === 'chats' ? (
        <ChatsPage embedded />
      ) : loading ? (
        <div className="bhk-card">
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>
            Calculating deterministic compatibility scores...
          </p>
        </div>
      ) : tab === 'discover' ? (
        currentCandidate ? (
          <div className="bhk-flatmate-spotlight">
            <div className="bhk-flatmate-media">
              {currentCandidate.avatar_url ? (
                <img
                  src={currentCandidate.avatar_url}
                  alt={currentCandidate.full_name}
                  className="bhk-flatmate-img"
                />
              ) : (
                <div className="bhk-flatmate-avatar-bg">
                  <span>{currentCandidate.full_name.charAt(0).toUpperCase()}</span>
                </div>
              )}
              <span className="bhk-compat-badge">
                {currentCandidate.compatibility.score}% compatible
              </span>
            </div>

            <div className="bhk-flatmate-body">
              <div className="bhk-property-top-row">
                <div>
                  <h2 style={{ margin: '0 0 2px', fontSize: 18 }}>
                    {currentCandidate.full_name}
                    {currentCandidate.age ? `, ${currentCandidate.age}` : ''}
                  </h2>
                  <p className="bhk-property-sub">
                    {currentCandidate.organization_name || currentCandidate.occupation} ·{' '}
                    {formatLocalityList(currentCandidate.preferred_localities)}
                  </p>
                </div>
                <div className="bhk-property-price-col">
                  <strong>
                    {currentCandidate.monthly_budget_max
                      ? formatINR(currentCandidate.monthly_budget_max)
                      : 'Flexible'}
                  </strong>
                  {currentCandidate.monthly_budget_max && <span>/mo</span>}
                  {currentCandidate.move_in_date && (
                    <div className="bhk-est-total">
                      Move-in{' '}
                      {new Date(currentCandidate.move_in_date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </div>
                  )}
                </div>
              </div>

              {currentCandidate.lifestyle_tags.length > 0 && (
                <div className="bhk-chips-row" style={{ margin: '10px 0' }}>
                  {currentCandidate.lifestyle_tags.map((tag) => (
                    <span key={tag} className="bhk-tag-warm">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="bhk-why-match-box">
                <strong style={{ display: 'block', fontSize: 13, marginBottom: 6 }}>
                  Why you match
                </strong>
                <ul className="bhk-why-list">
                  {currentCandidate.compatibility.why_you_match.map((reason) => (
                    <li key={reason}>
                      <span className="bhk-check-icon">✓</span> {reason}
                    </li>
                  ))}
                </ul>

                {currentCandidate.compatibility.potential_differences.length > 0 && (
                  <div style={{ marginTop: 8, fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                    <strong>Note:</strong>{' '}
                    {currentCandidate.compatibility.potential_differences.join(' · ')}
                  </div>
                )}
              </div>

              <div className="bhk-property-actions" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="bhk-btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => void handleInterest('pass')}
                >
                  Pass
                </button>
                <button
                  type="button"
                  className="bhk-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => void handleInterest('like')}
                >
                  Interested
                </button>
              </div>

              <button
                type="button"
                className="bhk-link-center"
                onClick={() =>
                  setExpandedProfile(
                    expandedProfile?.id === currentCandidate.id ? null : currentCandidate
                  )
                }
              >
                {expandedProfile?.id === currentCandidate.id ? 'Hide profile' : 'View profile'}
              </button>

              {expandedProfile?.id === currentCandidate.id && (
                <div className="bhk-profile-expand">
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
                    {currentCandidate.bio || 'No bio added yet.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bhk-card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>No more profiles right now</h2>
            <p style={{ color: 'var(--bhk-text-secondary)' }}>
              You&apos;ve reviewed all available flat seekers matching your current filters. Update
              your habits or check back soon.
            </p>
            <button type="button" className="bhk-btn-outline" onClick={() => void loadAll()}>
              Refresh discovery
            </button>
          </div>
        )
      ) : tab === 'requests' ? (
        <div className="bhk-stack">
          <div className="bhk-card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Incoming requests ({incoming.length})</h2>
            {incoming.length === 0 ? (
              <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
                No pending incoming requests.
              </p>
            ) : (
              incoming.map((req) => (
                <div key={req.interest_id} className="bhk-owner-listing-row">
                  <div>
                    <strong>{req.user.full_name}</strong> · {req.user.compatibility.score}% match
                    <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
                      {req.user.organization_name || req.user.occupation} ·{' '}
                      {req.user.compatibility.why_you_match.slice(0, 2).join(', ')}
                    </div>
                  </div>
                  <div className="bhk-inline-badges">
                    <button
                      type="button"
                      className="bhk-btn-outline"
                      onClick={() => void handleRespond(req.interest_id, 'reject')}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className="bhk-btn-primary"
                      style={{ padding: '9px 16px' }}
                      onClick={() => void handleRespond(req.interest_id, 'accept')}
                    >
                      Accept
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bhk-card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Sent interest ({outgoing.length})</h2>
            {outgoing.length === 0 ? (
              <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
                No pending outgoing requests.
              </p>
            ) : (
              outgoing.map((req) => (
                <div key={req.interest_id} className="bhk-owner-listing-row">
                  <div>
                    <strong>{req.user.full_name}</strong> · {req.user.compatibility.score}% match
                  </div>
                  <span className="bhk-tag-warm">Pending response</span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="bhk-card">
          <h2 style={{ marginTop: 0, fontSize: 18 }}>Mutual matches ({matches.length})</h2>
          {matches.length === 0 ? (
            <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
              Once both you and another flat seeker express interest, your match appears here.
            </p>
          ) : (
            matches.map((m) => (
              <div key={m.match_id} className="bhk-owner-listing-row">
                <div>
                  <strong>{m.user.full_name}</strong>{' '}
                  <span className="bhk-status-pill bhk-status-ok">
                    {m.user.compatibility.score}% compatible
                  </span>
                  <div style={{ fontSize: 13, color: 'var(--bhk-text-secondary)', marginTop: 4 }}>
                    {formatLocalityList(m.user.preferred_localities)} ·{' '}
                    {m.user.compatibility.why_you_match.slice(0, 2).join(', ')}
                  </div>
                </div>
                <div className="bhk-inline-badges">
                  <button
                    type="button"
                    className="bhk-btn-primary"
                    style={{ padding: '9px 16px' }}
                    onClick={() =>
                      void openMatchConversation(m.user.id).then((conv) => {
                        setTab('chats');
                        setSearchParams({ tab: 'chats', conversation: conv.id });
                      })
                    }
                  >
                    Message
                  </button>
                  <button
                    type="button"
                    className="bhk-btn-outline"
                    onClick={() => void handleUnmatch(m.match_id)}
                  >
                    Unmatch
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
