import { authorizedFetch } from './client';

export interface LifestylePreferences {
  sleep_schedule: 'early_sleeper' | 'moderate' | 'night_owl';
  wake_schedule: 'early_riser' | 'moderate' | 'late_riser';
  cleanliness_level: number;
  food_preference: 'veg' | 'non_veg' | 'eggetarian' | 'vegan';
  kitchen_veg_only: boolean;
  smoking: 'never' | 'outside_only' | 'occasionally' | 'regular';
  drinking: 'never' | 'occasionally' | 'regular';
  social_lifestyle: 'introvert' | 'balanced' | 'extrovert';
  guests_policy: 'no_guests' | 'rare_daytime' | 'occasional' | 'frequent';
  work_study_schedule: 'day_shift' | 'wfh_hybrid' | 'night_shift' | 'flexible';
  noise_tolerance: number;
  privacy_preference: number;
  ac_usage: 'rarely' | 'night_only' | 'moderate' | 'heavy';
  sharing_expectation: 'private_room' | 'shared_room' | 'flexible';
}

export interface SeekerCard {
  id: string;
  full_name: string;
  gender?: string;
  age: number | null;
  avatar_url: string | null;
  occupation: string;
  organization_name: string;
  preferred_city: string;
  preferred_localities: string[];
  monthly_budget_min: number | null;
  monthly_budget_max: number | null;
  move_in_date: string | null;
  bio: string;
  is_verified: boolean;
  lifestyle_tags: string[];
  compatibility: {
    score: number;
    why_you_match: string[];
    potential_differences: string[];
    breakdown?: Record<string, number>;
  };
}

export interface FlatmateRequestItem {
  interest_id: string;
  created_at: string;
  user: SeekerCard;
}

export interface MatchItem {
  match_id: number;
  matched_at: string;
  user: SeekerCard;
}

export async function fetchMyLifestyle(): Promise<LifestylePreferences> {
  const resp = await authorizedFetch('/users/me/lifestyle/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load lifestyle preferences.');
  return (await resp.json()) as LifestylePreferences;
}

export async function updateMyLifestyle(
  payload: LifestylePreferences
): Promise<LifestylePreferences> {
  const resp = await authorizedFetch('/users/me/lifestyle/', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not save lifestyle preferences.');
  return (await resp.json()) as LifestylePreferences;
}

export async function discoverFlatmates(): Promise<{ count: number; results: SeekerCard[] }> {
  const resp = await authorizedFetch('/flatmates/discover/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load compatible flatmates.');
  return (await resp.json()) as { count: number; results: SeekerCard[] };
}

export async function fetchFlatmateDetail(userId: string): Promise<SeekerCard> {
  const resp = await authorizedFetch(`/flatmates/${userId}/`, { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load flatmate profile.');
  return (await resp.json()) as SeekerCard;
}

export async function sendFlatmateInterest(
  userId: string,
  action: 'like' | 'pass'
): Promise<{ status: string; matched: boolean; match_id: number | null }> {
  const resp = await authorizedFetch(`/flatmates/${userId}/interest/`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
  if (!resp.ok) throw new Error('Could not record response.');
  return (await resp.json()) as { status: string; matched: boolean; match_id: number | null };
}

export async function fetchFlatmateRequests(): Promise<{
  incoming: FlatmateRequestItem[];
  outgoing: FlatmateRequestItem[];
}> {
  const resp = await authorizedFetch('/flatmates/requests/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load requests.');
  return (await resp.json()) as {
    incoming: FlatmateRequestItem[];
    outgoing: FlatmateRequestItem[];
  };
}

export async function respondToFlatmateRequest(
  interestId: string,
  action: 'accept' | 'reject'
): Promise<{ status: string; matched: boolean }> {
  const resp = await authorizedFetch(`/flatmates/requests/${interestId}/respond/`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
  if (!resp.ok) throw new Error('Could not respond to request.');
  return (await resp.json()) as { status: string; matched: boolean };
}

export async function fetchMatches(): Promise<{ count: number; results: MatchItem[] }> {
  const resp = await authorizedFetch('/matches/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load matches.');
  return (await resp.json()) as { count: number; results: MatchItem[] };
}

export async function unmatchFlatmate(matchId: number): Promise<void> {
  const resp = await authorizedFetch(`/matches/${matchId}/unmatch/`, { method: 'POST' });
  if (!resp.ok) throw new Error('Could not unmatch.');
}
