import { useEffect, useState } from 'react';
import logoDarkStage from '../assets/logo-dark-stage.png';

const INTRO_STORAGE_KEY = 'bhk_intro_played';

export function BrandIntroOverlay({ onFinish }: { onFinish: () => void }) {
  const [exiting, setExiting] = useState(false);

  const dismiss = () => {
    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    onFinish();
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const exitDelay = reduced ? 280 : 1220;
    const doneDelay = reduced ? 560 : 1760;

    const exitTimer = window.setTimeout(() => setExiting(true), exitDelay);
    const finishTimer = window.setTimeout(dismiss, doneDelay);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(finishTimer);
    };
  }, []);

  return (
    <div
      className={`bhk-intro-stage ${exiting ? 'is-exiting' : ''}`}
      role="presentation"
      onClick={dismiss}
    >
      <div className="bhk-intro-glow" aria-hidden="true" />

      <div className="bhk-intro-center">
        <img
          src={logoDarkStage}
          alt="findmeflats."
          className="bhk-intro-logo-pure"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
      </div>

      <button
        type="button"
        className="bhk-intro-skip"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
      >
        Skip →
      </button>
    </div>
  );
}
