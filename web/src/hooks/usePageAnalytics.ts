import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { sendPageTelemetry } from '../api/moderation';
import { useAuth } from '../context/AuthContext';

const SESSION_KEY = 'bhk_analytics_session_id';

function getSessionId(): string {
  if (typeof sessionStorage === 'undefined') return 'ssr-session';
  let existing = sessionStorage.getItem(SESSION_KEY);
  if (!existing) {
    existing =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY, existing);
  }
  return existing;
}

function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const width = window.innerWidth;
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function resolvePageName(pathname: string): string {
  if (pathname === '/') return 'Home';
  if (pathname.startsWith('/flats/') && pathname.length > '/flats/'.length) return 'Property Detail';
  const map: Record<string, string> = {
    '/flats': 'Flats Discovery',
    '/map': 'Map View',
    '/matches': 'Flatmates & Chats',
    '/chats': 'Chats & Groups',
    '/owner': 'Owner Studio',
    '/admin': 'Admin Console',
    '/profile': 'Profile & Habits',
    '/auth': 'Auth / Onboarding',
  };
  return map[pathname] || pathname;
}

export function usePageAnalytics(): void {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const prevPathRef = useRef<string>('');
  const activeStateRef = useRef<{
    visitId: string | null;
    path: string;
    pageName: string;
    accumulatedMs: number;
    visibleSince: number | null;
  } | null>(null);

  useEffect(() => {
    const sessionId = getSessionId();
    const deviceType = getDeviceType();
    const pageName = resolvePageName(pathname);
    const referrerPath = prevPathRef.current;
    prevPathRef.current = pathname;

    const now = Date.now();
    const state = {
      visitId: null as string | null,
      path: pathname,
      pageName,
      accumulatedMs: 0,
      visibleSince: document.visibilityState === 'visible' ? now : null,
    };
    activeStateRef.current = state;

    const currentDurationSeconds = (): number => {
      const activeMs =
        state.visibleSince !== null ? Date.now() - state.visibleSince : 0;
      return Math.max(0, Math.round((state.accumulatedMs + activeMs) / 1000));
    };

    let cancelled = false;
    void sendPageTelemetry({
      session_id: sessionId,
      path: pathname,
      page_name: pageName,
      referrer_path: referrerPath,
      device_type: deviceType,
      event_type: 'enter',
      duration_seconds: 0,
    }).then((res) => {
      if (!cancelled && res?.visit_id && activeStateRef.current === state) {
        state.visitId = res.visit_id;
      }
    });

    const flush = (eventType: 'heartbeat' | 'exit', keepalive = false) => {
      const duration = currentDurationSeconds();
      void sendPageTelemetry(
        {
          visit_id: state.visitId,
          session_id: sessionId,
          path: state.path,
          page_name: state.pageName,
          referrer_path: referrerPath,
          device_type: deviceType,
          event_type: eventType,
          duration_seconds: duration,
        },
        keepalive
      ).then((res) => {
        if (res?.visit_id && !state.visitId && activeStateRef.current === state) {
          state.visitId = res.visit_id;
        }
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (state.visibleSince !== null) {
          state.accumulatedMs += Date.now() - state.visibleSince;
          state.visibleSince = null;
        }
        flush('heartbeat', true);
      } else if (state.visibleSince === null) {
        state.visibleSince = Date.now();
      }
    };

    const handlePageHide = () => {
      if (state.visibleSince !== null) {
        state.accumulatedMs += Date.now() - state.visibleSince;
        state.visibleSince = null;
      }
      flush('exit', true);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        flush('heartbeat', false);
      }
    }, 15000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      if (state.visibleSince !== null) {
        state.accumulatedMs += Date.now() - state.visibleSince;
        state.visibleSince = null;
      }
      flush('exit', true);
    };
  }, [pathname, user?.id]);
}
