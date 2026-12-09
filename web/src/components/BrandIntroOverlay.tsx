import { useEffect, useState } from 'react';
import logoDarkStage from '../assets/logo-dark-stage.png';

const INTRO_STORAGE_KEY = 'bhk_intro_played';

const RIBBONS = [
  { left: '14%', color: '#E8531B', delay: '0.18s', width: '5px' },
  { left: '24%', color: '#173A6E', delay: '0.28s', width: '8px' },
  { left: '34%', color: '#FF7844', delay: '0.12s', width: '4px' },
  { left: '43%', color: '#FFFFFF', delay: '0.22s', width: '3px' },
  { left: '50%', color: '#E8531B', delay: '0.08s', width: '10px' },
  { left: '58%', color: '#FF925E', delay: '0.2s', width: '4px' },
  { left: '67%', color: '#173A6E', delay: '0.26s', width: '7px' },
  { left: '77%', color: '#E8531B', delay: '0.16s', width: '5px' },
  { left: '86%', color: '#FFFFFF', delay: '0.3s', width: '3px' },
];

export function BrandIntroOverlay({ onFinish }: { onFinish: () => void }) {
  const [exiting, setExiting] = useState(false);

  const dismiss = () => {
    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage access restrictions
    }
    onFinish();
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = reduced ? 350 : 1850;
    const doneDelay = reduced ? 700 : 2400;

    const fadeTimer = window.setTimeout(() => setExiting(true), fadeDelay);
    const finishTimer = window.setTimeout(dismiss, doneDelay);

    return () => {
      window.clearTimeout(fadeTimer);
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

      <div className="bhk-intro-ribbons" aria-hidden="true">
        {RIBBONS.map((r) => (
          <span
            key={r.left}
            className="bhk-intro-ribbon"
            style={{
              left: r.left,
              width: r.width,
              backgroundColor: r.color,
              animationDelay: r.delay,
            }}
          />
        ))}
      </div>

      <div className={`bhk-intro-center ${exiting ? 'is-zooming' : ''}`}>
        <div className="bhk-intro-logo-wrap">
          <img src={logoDarkStage} alt="bhk" className="bhk-intro-logo" />
          <span className="bhk-intro-sheen" aria-hidden="true" />
        </div>
        <span className="bhk-intro-tagline">AB BAAYE HAATH KA KHEL</span>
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
