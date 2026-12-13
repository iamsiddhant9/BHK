import * as SecureStore from 'expo-secure-store';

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

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  database: string;
  postgis: string;
  redis: string;
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, '') || 'http://10.0.2.2:8000/api/v1';

const ACCESS_KEY = 'bhk_access_token';
const REFRESH_KEY = 'bhk_refresh_token';

export async function getStoredTokens(): Promise<AuthTokens | null> {
  const access = await SecureStore.getItemAsync(ACCESS_KEY);
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!access || !refresh) return null;
  return { access, refresh };
}

export async function setStoredTokens(tokens: AuthTokens): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_KEY, tokens.access);
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh);
}

export async function clearStoredTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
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

async function parseJsonOrThrow<T>(response: Response, fallback: string): Promise<T> {
  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    throw new Error(extractApiError(data, fallback));
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health/`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`API returned ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}

async function refreshTokens(refresh: string): Promise<AuthTokens> {
  const response = await fetch(`${API_BASE_URL}/auth/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refresh }),
  });
  const data = await parseJsonOrThrow<{ access: string; refresh?: string }>(
    response,
    'Session expired. Please sign in again.'
  );
  const updated: AuthTokens = { access: data.access, refresh: data.refresh ?? refresh };
  await setStoredTokens(updated);
  return updated;
}

export async function authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const tokens = await getStoredTokens();
  if (!tokens) {
    throw new Error('Authentication required.');
  }

  const makeHeaders = (access: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${access}`);
    headers.set('Accept', 'application/json');
    if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return headers;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: makeHeaders(tokens.access),
  });

  if (response.status === 401) {
    try {
      const next = await refreshTokens(tokens.refresh);
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        headers: makeHeaders(next.access),
      });
    } catch {
      await clearStoredTokens();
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
  await setStoredTokens(data.tokens);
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
  await setStoredTokens(data.tokens);
  return data;
}

export async function logoutUser(): Promise<void> {
  const tokens = await getStoredTokens();
  if (tokens) {
    try {
      await authorizedFetch('/auth/logout/', {
        method: 'POST',
        body: JSON.stringify({ refresh: tokens.refresh }),
      });
    } catch {
      // Ignore server errors during sign-out cleanup
    }
  }
  await clearStoredTokens();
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

export async function uploadAvatar(asset: {
  uri: string;
  name?: string;
  mimeType?: string;
}): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('avatar', {
    uri: asset.uri,
    name: asset.name || 'avatar.jpg',
    type: asset.mimeType || 'image/jpeg',
  } as unknown as Blob);
  const response = await authorizedFetch('/users/me/avatar/', {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<UserProfile>(response, 'Avatar upload failed.');
}

export interface AuthConfig {
  google_client_id: string;
  email_otp_enabled: boolean;
  phone_otp_enabled: boolean;
}

export async function fetchAuthConfig(): Promise<AuthConfig> {
  const response = await fetch(`${API_BASE_URL}/auth/config/`, {
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<AuthConfig>(response, 'Could not load auth config.');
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
  await setStoredTokens(data.tokens);
  return data;
}

export async function requestOtpChallenge(payload: {
  target: string;
  purpose: 'login' | 'phone_verify' | 'password_reset';
}): Promise<{ detail: string; challenge_id: string; expires_at: string; dev_code?: string }> {
  const tokens = await getStoredTokens();
  const response = tokens
    ? await authorizedFetch('/auth/otp/request/', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    : await fetch(`${API_BASE_URL}/auth/otp/request/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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
  const tokens = await getStoredTokens();
  const response = tokens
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
    await setStoredTokens(data.tokens);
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
  await setStoredTokens(data.tokens);
  return data;
}
