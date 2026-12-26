import { useEffect, useState } from 'react';
import logoDarkStage from '../assets/logo-dark-stage.png';

const INTRO_STORAGE_KEY = 'bhk_intro_played';
const LOCALITIES = ['Kharghar', 'Nerul', 'Seawoods', 'CBD Belapur', 'Vashi'];

export function BrandIntroOverlay({ onFinish }: { onFinish: () => void }) {
  const [exiting, setExiting] = useState(false);
  const [areaIdx, setAreaIdx] = useState(0);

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

    const areaTimer = window.setInterval(() => {
      setAreaIdx((prev) => (prev + 1) % LOCALITIES.length);
    }, 420);

    const exitDelay = reduced ? 320 : 1850;
    const doneDelay = reduced ? 600 : 2380;

    const exitTimer = window.setTimeout(() => setExiting(true), exitDelay);
    const finishTimer = window.setTimeout(dismiss, doneDelay);

    return () => {
      window.clearInterval(areaTimer);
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
      <div className="bhk-intro-grid" aria-hidden="true" />
      <div className="bhk-intro-glow" aria-hidden="true" />
      <div className="bhk-intro-rings-orbit" aria-hidden="true">
        <div className="bhk-intro-ring bhk-intro-ring-outer" />
        <div className="bhk-intro-ring bhk-intro-ring-inner" />
      </div>

      <div className="bhk-intro-center">
        <div className="bhk-intro-logo-frame">
          <img
            src={logoDarkStage}
            alt="findmeflats."
            className="bhk-intro-logo-pure"
            loading="eager"
            decoding="sync"
            fetchPriority="high"
          />
          <div className="bhk-intro-sheen" aria-hidden="true" />
        </div>

        <div className="bhk-intro-caption">
          <span className="bhk-intro-tagline">Verified flats &amp; flatmates</span>
          <span key={LOCALITIES[areaIdx]} className="bhk-intro-area-pill">
            {LOCALITIES[areaIdx]}
          </span>
        </div>

        <div className="bhk-intro-track" aria-hidden="true">
          <div className="bhk-intro-progress" />
        </div>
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
