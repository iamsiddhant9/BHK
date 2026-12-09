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

    const fadeDelay = reduced ? 320 : 1720;
    const doneDelay = reduced ? 650 : 2360;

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
          {/* Exact 1072x204 SVG strokes that draw left-to-right into the findmeflats. wordmark */}
          <svg
            viewBox="0 0 1072 204"
            className="bhk-intro-svg"
            fill="none"
            aria-hidden="true"
          >
            {/* f + i */}
            <path
              d="M 60 176 L 60 58 Q 60 32 88 32 L 100 32 M 28 84 L 96 84"
              pathLength={100}
              className="bhk-stroke bhk-stroke-f1"
            />
            <path
              d="M 122 36 L 122 52 M 122 80 L 122 176"
              pathLength={100}
              className="bhk-stroke bhk-stroke-i"
            />
            {/* n */}
            <path
              d="M 162 176 L 162 110 Q 162 84 195 84 Q 227 84 227 116 L 227 176"
              pathLength={100}
              className="bhk-stroke bhk-stroke-n"
            />
            {/* d + connected bridge & m */}
            <path
              d="M 332 106 A 42 42 0 1 0 332 152 M 335 28 L 335 162"
              pathLength={100}
              className="bhk-stroke bhk-stroke-d"
            />
            <path
              d="M 326 168 L 385 94 Q 402 82 418 92 Q 427 100 427 120 L 427 176 M 427 116 Q 436 84 466 84 Q 498 84 504 114 L 504 176"
              pathLength={100}
              className="bhk-stroke bhk-stroke-m"
            />
            {/* Signature #E8531B house accent wedge under d-m bridge */}
            <path
              d="M 364 178 L 364 156 L 391 124 L 391 178 Z"
              pathLength={100}
              className="bhk-intro-wedge"
            />
            {/* e + f + l */}
            <path
              d="M 544 128 L 614 128 Q 614 84 574 84 Q 536 84 536 128 Q 536 174 578 174 Q 604 174 614 158"
              pathLength={100}
              className="bhk-stroke bhk-stroke-e"
            />
            <path
              d="M 660 176 L 660 58 Q 660 32 688 32 L 702 32 M 628 84 L 696 84 M 727 28 L 727 176"
              pathLength={100}
              className="bhk-stroke bhk-stroke-fl"
            />
            {/* a + t + s */}
            <path
              d="M 836 106 A 42 42 0 1 0 836 154 M 836 84 L 836 176"
              pathLength={100}
              className="bhk-stroke bhk-stroke-a"
            />
            <path
              d="M 880 42 L 880 156 Q 880 176 902 174 M 858 84 L 908 84 M 998 98 Q 964 78 936 94 Q 918 106 946 122 L 982 134 Q 1004 146 986 164 Q 958 178 922 162"
              pathLength={100}
              className="bhk-stroke bhk-stroke-ts"
            />
            {/* Signature #E8531B trailing dot */}
            <circle cx="1032" cy="164" r="15" className="bhk-intro-dot" />
          </svg>

          {/* Crisp pixel-aligned final mark crossfades cleanly once strokes form findmeflats. */}
          <img src={logoDarkStage} alt="findmeflats." className="bhk-intro-final-logo" />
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
