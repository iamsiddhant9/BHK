import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import logoHorizontal from '../assets/logo-horizontal.png';

export const LAUNCH_NOTICE_STORAGE_KEY = 'bhk_launch_notice_seen';

export function LaunchNoticeModal({
  ready = true,
  visible,
  onDismiss,
}: {
  ready?: boolean;
  visible: boolean;
  onDismiss: () => void;
}) {
  const location = useLocation();
  const [delayElapsed, setDelayElapsed] = useState(false);

  useEffect(() => {
    if (!ready || !visible) {
      setDelayElapsed(false);
      return;
    }
    const timer = window.setTimeout(() => setDelayElapsed(true), 1900);
    return () => window.clearTimeout(timer);
  }, [ready, visible]);

  if (!ready || !visible || !delayElapsed || location.pathname !== '/') {
    return null;
  }

  return (
    <div
      className="bhk-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-notice-title"
    >
      <div className="bhk-modal-card" style={{ maxWidth: 420 }}>
        <div className="bhk-modal-top">
          <img src={logoHorizontal} alt="findmeflats." style={{ height: 24, width: 'auto' }} />
          <button
            type="button"
            className="bhk-modal-close"
            aria-label="Close launch notification"
            onClick={onDismiss}
          >
            ✕
          </button>
        </div>

        <span
          style={{
            display: 'inline-block',
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--bhk-primary)',
            backgroundColor: 'var(--bhk-primary-soft)',
            padding: '4px 10px',
            borderRadius: 999,
            marginBottom: 10,
          }}
        >
          Preview Notice
        </span>

        <h2 id="launch-notice-title" style={{ margin: '0 0 8px', fontSize: 21 }}>
          Launching soon with original listings
        </h2>
        <p style={{ margin: '0 0 18px', fontSize: 14, lineHeight: 1.55, color: 'var(--bhk-text-secondary)' }}>
          Currently previewing sample flats &amp; PGs while we onboard verified Navi Mumbai owners.
        </p>

        <button
          type="button"
          className="bhk-btn-primary"
          style={{ width: '100%' }}
          onClick={onDismiss}
        >
          Got it, explore preview
        </button>
      </div>
    </div>
  );
}
