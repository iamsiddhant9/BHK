import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  runAIFlatHunter,
  type AIRecommendedProperty,
  type ExtractedRequirements,
} from '../api/aiHunter';
import type { SeekerCard } from '../api/flatmates';
import { formatBhkLabel, formatINR } from '../api/properties';

interface ChatTurn {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  criteria?: ExtractedRequirements;
  properties?: AIRecommendedProperty[];
  flatmates?: SeekerCard[];
  queryUsed?: string;
}

const STARTER_PROMPTS = [
  '2BHK near DY Patil Nerul under ₹10,000 per person + compatible flatmate',
  'Verified 1BHK near Seawoods station ready to move',
  'Furnished flat in Kharghar near metro under ₹15,000',
];

export function AiAssistantWidget() {
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [calloutVisible, setCalloutVisible] = useState(true);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'Hi! Tell me your budget, college/office, preferred Navi Mumbai area, or flatmate needs—I will find the best verified matches for you.',
    },
  ]);

  if (location.pathname === '/admin') {
    return null;
  }

  const sendPrompt = async (promptText: string) => {
    const cleaned = promptText.trim();
    if (cleaned.length < 4 || loading) return;

    setOpen(true);
    setCalloutVisible(false);
    setInput('');
    const userTurnId = `u-${Date.now()}`;
    setTurns((prev) => [...prev, { id: userTurnId, sender: 'user', text: cleaned }]);
    setLoading(true);

    try {
      const res = await runAIFlatHunter(cleaned);
      const count = res.results.length;
      const summaryParts: string[] = [];
      if (res.extracted_criteria.localities.length) {
        summaryParts.push(res.extracted_criteria.localities.join(', '));
      }
      if (res.extracted_criteria.max_budget) {
        summaryParts.push(`<= ${formatINR(res.extracted_criteria.max_budget)}`);
      }
      const replyText =
        count > 0
          ? `Found ${count} matching ${count === 1 ? 'home' : 'homes'}${summaryParts.length ? ` (${summaryParts.join(' · ')})` : ''}. Top picks below:`
          : res.empty_state_message ||
            'No exact flats matched right now—try increasing your budget or adding nearby stations.';

      setTurns((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: replyText,
          criteria: res.extracted_criteria,
          properties: res.results.slice(0, 3),
          flatmates: (res.suggested_flatmates || []).slice(0, 2),
          queryUsed: cleaned,
        },
      ]);
    } catch (err) {
      setTurns((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text:
            err instanceof Error
              ? err.message
              : 'Could not reach BHK AI right now. Try again in a few seconds.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  return (
    <div className="bhk-ai-widget-root" aria-live="polite">
      {!open && calloutVisible && (
        <div className="bhk-ai-callout">
          <button
            type="button"
            className="bhk-ai-callout-body"
            onClick={() => {
              setOpen(true);
              setCalloutVisible(false);
            }}
          >
            <strong>✨ Confused where to start?</strong>
            <span>Chat with BHK AI to find the best flats &amp; flatmates for you.</span>
          </button>
          <button
            type="button"
            className="bhk-ai-callout-close"
            aria-label="Dismiss AI tip"
            onClick={() => setCalloutVisible(false)}
          >
            ✕
          </button>
        </div>
      )}

      {open && (
        <div className="bhk-ai-drawer" role="dialog" aria-label="BHK AI Assistant Chatbox">
          <div className="bhk-ai-drawer-head">
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>✨ BHK AI Flat Finder</div>
              <div style={{ fontSize: 11, opacity: 0.85 }}>
                Ask in plain English to find your best match
              </div>
            </div>
            <button
              type="button"
              className="bhk-ai-close-btn"
              aria-label="Close AI chatbox"
              onClick={() => setOpen(false)}
            >
              ✕
            </button>
          </div>

          <div className="bhk-ai-drawer-feed">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`bhk-ai-msg ${turn.sender === 'user' ? 'user' : 'ai'}`}
              >
                <p style={{ margin: 0, fontSize: 13 }}>{turn.text}</p>

                {turn.properties && turn.properties.length > 0 && (
                  <div className="bhk-ai-results">
                    {turn.properties.map((prop) => (
                      <Link
                        key={prop.id}
                        to={`/flats/${prop.id}`}
                        className="bhk-ai-mini-card"
                        onClick={() => setOpen(false)}
                      >
                        <div className="bhk-ai-mini-top">
                          <strong>{prop.title}</strong>
                          <span>{formatINR(prop.monthly_rent)}/mo</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--bhk-text-secondary)' }}>
                          {formatBhkLabel(prop.bhk_type)} · {prop.locality.name}
                          {prop.is_verified ? ' · ✓ Verified' : ''}
                        </div>
                        {prop.recommendation_reason && (
                          <div style={{ fontSize: 11, color: 'var(--bhk-primary)', marginTop: 2 }}>
                            {prop.recommendation_reason}
                          </div>
                        )}
                      </Link>
                    ))}
                  </div>
                )}

                {turn.flatmates && turn.flatmates.length > 0 && (
                  <div style={{ marginTop: 6, fontSize: 12 }}>
                    <strong>Compatible flatmates:</strong>{' '}
                    {turn.flatmates
                      .map((f) => `${f.full_name} (${f.compatibility.score}%)`)
                      .join(' · ')}
                  </div>
                )}

                {turn.queryUsed && (
                  <button
                    type="button"
                    className="bhk-ai-more-btn"
                    onClick={() => {
                      setOpen(false);
                      navigate(`/flats?ai=1&q=${encodeURIComponent(turn.queryUsed || '')}`);
                    }}
                  >
                    Open full AI matches &amp; map →
                  </button>
                )}
              </div>
            ))}

            {turns.length <= 1 && (
              <div className="bhk-ai-starters">
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--bhk-text-muted)' }}>
                  TRY ASKING:
                </div>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="bhk-ai-starter-btn"
                    onClick={() => void sendPrompt(prompt)}
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="bhk-ai-msg ai">
                <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
                  BHK AI is finding the best matches for you...
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="bhk-ai-drawer-form">
            <input
              type="text"
              className="bhk-input"
              style={{ flex: 1, padding: '8px 10px', fontSize: 13 }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. 2BHK in Nerul under ₹10k..."
              minLength={4}
              required
            />
            <button
              type="submit"
              className="bhk-btn-primary"
              style={{ padding: '8px 14px', fontSize: 13 }}
              disabled={loading}
            >
              Ask AI
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="bhk-ai-fab"
        onClick={() => {
          setOpen((v) => !v);
          setCalloutVisible(false);
        }}
        aria-expanded={open}
      >
        <span>✨</span>
        <span>{open ? 'Hide BHK AI' : 'Ask BHK AI'}</span>
      </button>
    </div>
  );
}
