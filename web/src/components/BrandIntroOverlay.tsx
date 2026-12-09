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

    const fadeDelay = reduced ? 350 : 2150;
    const doneDelay = reduced ? 700 : 2700;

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

      <div className={`bhk-intro-center ${exiting ? 'is-zooming' : ''}`}>
        <div className="bhk-intro-form-box">
          {/* Exact 520x272 SVG strokes that draw and assemble into the bhk logo */}
          <svg
            viewBox="0 0 520 272"
            className="bhk-intro-svg"
            fill="none"
            aria-hidden="true"
          >
            {/* b vertical stem */}
            <path
              d="M 48 30 L 48 168"
              pathLength={100}
              className="bhk-stroke bhk-stroke-b-stem"
            />
            {/* b circular bowl */}
            <path
              d="M 48 156 A 57 59 0 1 1 48 168"
              pathLength={100}
              className="bhk-stroke bhk-stroke-b-bowl"
            />
            {/* h tall stem */}
            <path
              d="M 213 30 L 213 136"
              pathLength={100}
              className="bhk-stroke bhk-stroke-h-stem"
            />
            {/* Signature diagonal bridge from b sweeping over h arch down to baseline */}
            <path
              d="M 140 214 L 222 122 Q 246 105 272 105 Q 317 105 317 156 L 317 238"
              pathLength={100}
              className="bhk-stroke bhk-stroke-h-arch"
            />
            {/* k vertical stem */}
            <path
              d="M 370 30 L 370 238"
              pathLength={100}
              className="bhk-stroke bhk-stroke-k-stem"
            />
            {/* k upper diagonal arm */}
            <path
              d="M 376 176 L 468 96"
              pathLength={100}
              className="bhk-stroke bhk-stroke-k-top"
            />
            {/* k lower diagonal leg */}
            <path
              d="M 412 150 L 468 238"
              pathLength={100}
              className="bhk-stroke bhk-stroke-k-leg"
            />
            {/* Burnt-orange house accent wedge underneath h */}
            <path
              d="M 195 238 L 195 212 L 225 178 L 229 178 L 229 238 Z"
              pathLength={100}
              className="bhk-intro-wedge"
            />
          </svg>

          {/* Crisp pixel-aligned final mark crossfades cleanly once strokes form the logo */}
          <img src={logoDarkStage} alt="bhk" className="bhk-intro-final-logo" />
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
