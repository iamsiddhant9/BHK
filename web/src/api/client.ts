export type UserRole = 'seeker' | 'owner' | 'admin';
export type Occupation = 'student' | 'working_professional' | 'freelancer' | 'other';
export type Gender = 'unspecified' | 'female' | 'male' | 'other';

export interface UserProfile {
  full_name: string;
  avatar_url: string | null;
  gender: Gender;
  age: number | null;
  occupation: Occupation;
  organization_name: string;
  preferred_city: string;
  preferred_localities: string[];
  monthly_budget_min: number | null;
  monthly_budget_max: number | null;
  move_in_date: string | null;
  bio: string;
  is_verified: boolean;
  updated_at: string;
}

export interface AuthUser {
  id: string;
  email: string;
  phone_number: string | null;
  phone_verified: boolean;
  role: UserRole;
  created_at: string;
  profile: UserProfile;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  database: string;
  postgis: string;
  redis: string;
}

/** Normalize VITE_API_BASE_URL so host-only or scheme-less values still target /api/v1. */
export function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:8000/api/v1';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return /\/api\/v1$/i.test(withScheme) ? withScheme : `${withScheme}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

const ACCESS_KEY = 'bhk_access_token';
const REFRESH_KEY = 'bhk_refresh_token';

export function getStoredTokens(): AuthTokens | null {
  if (typeof localStorage === 'undefined') return null;
  const access = localStorage.getItem(ACCESS_KEY);
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!access || !refresh) return null;
  return { access, refresh };
}

export function setStoredTokens(tokens: AuthTokens): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(ACCESS_KEY, tokens.access);
  localStorage.setItem(REFRESH_KEY, tokens.refresh);
}

export function clearStoredTokens(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function extractApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const record = payload as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;
  for (const value of Object.values(record)) {
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      const nested = extractApiError(value, '');
      if (nested) return nested;
    }
  }
  return fallback;
}

async function parseJsonOrThrow<T>(response: Response, fallbackError: string): Promise<T> {
  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    throw new Error(extractApiError(data, fallbackError));
  }
  return data as T;
}

export async function fetchApiHealth(signal?: AbortSignal): Promise<HealthStatus> {
  const response = await fetch(`${API_BASE_URL}/health/`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return (await response.json()) as HealthStatus;
}

export async function refreshAccessToken(refreshToken: string): Promise<AuthTokens> {
  const response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refresh: refreshToken }),
  });
  const data = await parseJsonOrThrow<{ access: string; refresh?: string }>(
    response,
    'Session expired. Please sign in again.'
  );
  const updated: AuthTokens = {
    access: data.access,
    refresh: data.refresh ?? refreshToken,
  };
  setStoredTokens(updated);
  return updated;
}

export async function authorizedFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tokens = getStoredTokens();
  if (!tokens) {
    throw new Error('Authentication required.');
  }

  const makeHeaders = (access: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${access}`);
    if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('Accept', 'application/json');
    return headers;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: makeHeaders(tokens.access),
  });

  if (response.status === 401) {
    try {
      const refreshed = await refreshAccessToken(tokens.refresh);
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        headers: makeHeaders(refreshed.access),
      });
    } catch {
      clearStoredTokens();
      throw new Error('Session expired. Please sign in again.');
    }
  }

  return response;
}

export async function registerUser(payload: {
  email: string;
  password: string;
  full_name: string;
  role: 'seeker' | 'owner';
  gender?: Gender;
  phone_number?: string;
}): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/register/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthResponse>(response, 'Registration failed.');
  setStoredTokens(data.tokens);
  return data;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthResponse>(response, 'Invalid email or password.');
  setStoredTokens(data.tokens);
  return data;
}

export async function logoutUser(): Promise<void> {
  const tokens = getStoredTokens();
  if (tokens) {
    try {
      await authorizedFetch('/auth/logout/', {
        method: 'POST',
        body: JSON.stringify({ refresh: tokens.refresh }),
      });
    } catch {
      // Clear local session regardless of server response
    }
  }
  clearStoredTokens();
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const response = await authorizedFetch('/users/me/', { method: 'GET' });
  return parseJsonOrThrow<AuthUser>(response, 'Could not load profile.');
}

export async function updateCurrentUser(payload: {
  phone_number?: string | null;
  profile?: Partial<Omit<UserProfile, 'avatar_url' | 'is_verified' | 'updated_at'>>;
}): Promise<AuthUser> {
  const response = await authorizedFetch('/users/me/', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<AuthUser>(response, 'Could not update profile.');
}

export async function uploadAvatar(file: File): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('avatar', file);
  const response = await authorizedFetch('/users/me/avatar/', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<UserProfile>(response, 'Avatar upload failed.');
}

export async function changePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<void> {
  const response = await authorizedFetch('/auth/change-password/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await parseJsonOrThrow<{ detail: string }>(response, 'Could not update password.');
}

export interface AuthConfig {
  google_client_id: string;
  email_otp_enabled: boolean;
  phone_otp_enabled: boolean;
}

let cachedAuthConfig: AuthConfig | null = null;

export async function fetchAuthConfig(): Promise<AuthConfig> {
  if (cachedAuthConfig) return cachedAuthConfig;
  const response = await fetch(`${API_BASE_URL}/auth/config/`, {
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonOrThrow<AuthConfig>(response, 'Could not load auth config.');
  cachedAuthConfig = data;
  return data;
}

export async function googleLoginUser(payload: {
  id_token?: string;
  access_token?: string;
  role?: 'seeker' | 'owner';
}): Promise<AuthResponse & { is_new_user?: boolean }> {
  const response = await fetch(`${API_BASE_URL}/auth/google/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthResponse & { is_new_user?: boolean }>(
    response,
    'Google sign-in failed.'
  );
  setStoredTokens(data.tokens);
  return data;
}

export async function requestOtpChallenge(payload: {
  target: string;
  purpose: 'login' | 'phone_verify' | 'password_reset';
}): Promise<{ detail: string; challenge_id: string; expires_at: string; dev_code?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const response = getStoredTokens()
    ? await authorizedFetch('/auth/otp/request/', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    : await fetch(`${API_BASE_URL}/auth/otp/request/`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
  return parseJsonOrThrow(response, 'Could not request verification code.');
}

export async function verifyOtpChallenge(payload: {
  target: string;
  code: string;
  purpose: 'login' | 'phone_verify' | 'password_reset';
}): Promise<{
  detail: string;
  verified: boolean;
  user?: AuthUser;
  tokens?: AuthTokens;
}> {
  const response = getStoredTokens()
    ? await authorizedFetch('/auth/otp/verify/', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    : await fetch(`${API_BASE_URL}/auth/otp/verify/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
  const data = await parseJsonOrThrow<{
    detail: string;
    verified: boolean;
    user?: AuthUser;
    tokens?: AuthTokens;
  }>(response, 'Invalid verification code.');
  if (data.tokens) {
    setStoredTokens(data.tokens);
  }
  return data;
}

export async function requestPasswordReset(
  email: string
): Promise<{ detail: string; dev_code?: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/password-reset/request/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email: email.trim() }),
  });
  return parseJsonOrThrow<{ detail: string; dev_code?: string }>(
    response,
    'Could not send password reset code.'
  );
}

export async function confirmPasswordReset(payload: {
  email: string;
  code: string;
  new_password: string;
}): Promise<AuthResponse & { detail: string }> {
  const response = await fetch(`${API_BASE_URL}/auth/password-reset/confirm/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      email: payload.email.trim(),
      code: payload.code.trim(),
      new_password: payload.new_password,
    }),
  });
  const data = await parseJsonOrThrow<AuthResponse & { detail: string }>(
    response,
    'Could not reset password.'
  );
  setStoredTokens(data.tokens);
  return data;
}
