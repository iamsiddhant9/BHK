import { useEffect, useRef, useState } from 'react';
import { fetchAuthConfig } from '../api/client';
import { useAuth } from '../context/AuthContext';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  role?: 'seeker' | 'owner';
  onSuccess: () => void;
  onError: (msg: string) => void;
}

export function GoogleSignInButton({
  role = 'seeker',
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { loginWithGoogle } = useAuth();
  const btnContainerRef = useRef<HTMLDivElement | null>(null);
  const [clientId, setClientId] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
  );
  const [gsiReady, setGsiReady] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (clientId) return;
    fetchAuthConfig()
      .then((cfg) => {
        if (cfg.google_client_id) setClientId(cfg.google_client_id.trim());
      })
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const initButton = () => {
      if (cancelled || !window.google?.accounts?.id || !btnContainerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp) => {
          if (!resp.credential) {
            onError('Google sign-in did not return an identity token.');
            return;
          }
          setLoading(true);
          try {
            await loginWithGoogle({ id_token: resp.credential, role });
            onSuccess();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
      });
      btnContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(btnContainerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        width: Math.min(360, btnContainerRef.current.offsetWidth || 320),
      });
      setGsiReady(true);
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', initButton);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', initButton);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initButton;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [clientId, role, loginWithGoogle, onSuccess, onError]);

  return (
    <div className="bhk-google-wrap">
      {clientId ? (
        <div
          ref={btnContainerRef}
          className="bhk-google-slot"
          aria-busy={loading}
          style={{ minHeight: gsiReady ? undefined : 42 }}
        />
      ) : null}

      {!gsiReady && (
        <button
          type="button"
          className="bhk-google-fallback-btn"
          disabled={loading}
          onClick={() =>
            onError(
              'Google Sign-In needs GOOGLE_OAUTH_CLIENT_ID configured on the backend (Render) and VITE_GOOGLE_CLIENT_ID on Vercel.'
            )
          }
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27a12 12 0 0 0 0 10.76l4-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.27 6.62l4 3.1c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
        </button>
      )}
    </div>
  );
}
