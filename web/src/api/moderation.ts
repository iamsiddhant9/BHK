import { API_BASE_URL, authorizedFetch, getStoredTokens } from './client';
import type { CostSummary, PropertyItem } from './properties';

export interface VerificationItem {
  id: string;
  property: string;
  property_title: string;
  requested_by_email: string;
  verification_type: 'document' | 'video_walkthrough' | 'field_check';
  evidence_notes: string;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string;
  verified_at: string | null;
  created_at: string;
}

export interface ReportItem {
  id: string;
  reporter_email: string;
  target_type: 'property' | 'user' | 'message';
  target_summary: string;
  reason: string;
  details: string;
  status: string;
  resolution_notes: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface AdminActivitySummary {
  total_users: number;
  signed_in_accounts?: number;
  all_time_visitors?: number;
  total_page_views?: number;
  active_properties: number;
  expired_properties: number;
  verified_properties: number;
  pending_verifications: number;
  open_reports: number;
  active_matches: number;
  total_groups: number;
}

export async function fetchCostBreakdown(
  propertyId: string,
  splitCount: number
): Promise<CostSummary> {
  const resp = await fetch(
    `${API_BASE_URL}/properties/${propertyId}/cost-breakdown/?split_count=${splitCount}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!resp.ok) throw new Error('Could not calculate cost breakdown.');
  return (await resp.json()) as CostSummary;
}

export async function reconfirmProperty(propertyId: string): Promise<PropertyItem> {
  const resp = await authorizedFetch(`/properties/${propertyId}/reconfirm/`, {
    method: 'POST',
    body: '{}',
  });
  if (!resp.ok) throw new Error('Could not reconfirm listing.');
  return (await resp.json()) as PropertyItem;
}

export async function requestVerification(
  propertyId: string,
  verificationType: 'document' | 'video_walkthrough' | 'field_check' = 'document',
  evidenceNotes = ''
): Promise<VerificationItem> {
  const resp = await authorizedFetch('/moderation/verifications/request/', {
    method: 'POST',
    body: JSON.stringify({
      property_id: propertyId,
      verification_type: verificationType,
      evidence_notes: evidenceNotes,
    }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Could not request verification.');
  }
  return (await resp.json()) as VerificationItem;
}

export async function submitReport(payload: {
  target_type: 'property' | 'user' | 'message';
  target_id: string;
  reason: string;
  details?: string;
}): Promise<ReportItem> {
  const resp = await authorizedFetch('/moderation/reports/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not submit report.');
  return (await resp.json()) as ReportItem;
}

export async function fetchNotifications(): Promise<{
  unread_count: number;
  results: NotificationItem[];
}> {
  const resp = await authorizedFetch('/notifications/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load notifications.');
  return (await resp.json()) as { unread_count: number; results: NotificationItem[] };
}

export async function markAllNotificationsRead(): Promise<void> {
  await authorizedFetch('/notifications/read-all/', { method: 'POST', body: '{}' });
}

export async function fetchAdminActivity(): Promise<AdminActivitySummary> {
  const resp = await authorizedFetch('/moderation/admin/activity/', { method: 'GET' });
  if (!resp.ok) throw new Error('Admin access required.');
  return (await resp.json()) as AdminActivitySummary;
}

export async function fetchAdminVerifications(): Promise<VerificationItem[]> {
  const resp = await authorizedFetch('/moderation/admin/verifications/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load verification queue.');
  const data = (await resp.json()) as { results: VerificationItem[] };
  return data.results;
}

export async function reviewVerification(
  id: string,
  action: 'approve' | 'reject',
  rejectionReason = ''
): Promise<VerificationItem> {
  const resp = await authorizedFetch(`/moderation/admin/verifications/${id}/review/`, {
    method: 'POST',
    body: JSON.stringify({ action, rejection_reason: rejectionReason }),
  });
  if (!resp.ok) throw new Error('Could not review verification.');
  return (await resp.json()) as VerificationItem;
}

export async function fetchAdminReports(): Promise<ReportItem[]> {
  const resp = await authorizedFetch('/moderation/admin/reports/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load reports.');
  const data = (await resp.json()) as { results: ReportItem[] };
  return data.results;
}

export async function resolveAdminReport(
  id: string,
  payload: {
    status: 'resolved_action_taken' | 'dismissed';
    resolution_notes?: string;
    remove_property?: boolean;
    deactivate_user?: boolean;
  }
): Promise<ReportItem> {
  const resp = await authorizedFetch(`/moderation/admin/reports/${id}/resolve/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not resolve report.');
  return (await resp.json()) as ReportItem;
}

export interface PageVisitPayload {
  visit_id?: string | null;
  session_id: string;
  path: string;
  page_name: string;
  referrer_path?: string;
  device_type: 'mobile' | 'tablet' | 'desktop';
  event_type: 'enter' | 'heartbeat' | 'exit';
  duration_seconds: number;
}

export async function sendPageTelemetry(
  payload: PageVisitPayload,
  keepalive = false
): Promise<{ visit_id: string; duration_seconds: number } | null> {
  try {
    const tokens = getStoredTokens();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (tokens?.access) {
      headers.Authorization = `Bearer ${tokens.access}`;
    }
    const resp = await fetch(`${API_BASE_URL}/moderation/telemetry/page-visit/`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      keepalive,
    });
    if (!resp.ok) return null;
    return (await resp.json()) as { visit_id: string; duration_seconds: number };
  } catch {
    return null;
  }
}

export interface SwotInsight {
  title: string;
  metric: string;
  impact: 'high' | 'medium';
  detail: string;
  action: string;
}

export interface AdminUserJourney {
  visitor_key: string;
  user_id: string | null;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  is_live_now: boolean;
  total_visits: number;
  total_stay_seconds: number;
  avg_stay_seconds: number;
  top_page: string;
  last_page: string;
  last_path: string;
  device_type: string;
  last_seen_at: string;
  pages_breakdown: Array<{
    page_name: string;
    path: string;
    visits: number;
    total_seconds: number;
    avg_seconds: number;
  }>;
  recent_steps: Array<{
    id: string;
    path: string;
    page_name: string;
    referrer_path: string;
    duration_seconds: number;
    device_type: string;
    entered_at: string;
    last_heartbeat_at: string;
    is_live: boolean;
  }>;
}

export interface AdminAnalyticsOverview {
  window_days: number;
  generated_at: string;
  summary: AdminActivitySummary & {
    signed_in_accounts: number;
    seekers_count: number;
    owners_count: number;
    admins_count: number;
    active_users: number;
    verified_phone_users: number;
    users_with_habits: number;
    removed_properties: number;
    total_enquiries: number;
    total_messages: number;
    total_ai_searches: number;
    total_page_views: number;
    all_time_page_views: number;
    unique_visitors: number;
    signed_in_visitors: number;
    guest_visitors: number;
    all_time_visitors: number;
    avg_session_seconds: number;
    active_now_count: number;
  };
  active_visitors_now: Array<{
    visit_id: string;
    user_id: string | null;
    email: string;
    full_name: string;
    role: string;
    path: string;
    page_name: string;
    duration_seconds: number;
    device_type: string;
    last_heartbeat_at: string;
  }>;
  trends: Array<{
    date: string;
    signups: number;
    page_views: number;
    avg_stay_seconds: number;
    listings: number;
    enquiries: number;
    ai_searches: number;
    matches: number;
    messages: number;
  }>;
  page_stats: Array<{
    page_name: string;
    sample_path: string;
    visits: number;
    unique_users: number;
    unique_sessions: number;
    total_seconds: number;
    avg_seconds: number;
    max_seconds: number;
    bounce_rate_pct: number;
    active_now: number;
  }>;
  user_journeys: AdminUserJourney[];
  recent_visits: Array<{
    id: string;
    user_id: string | null;
    user_email: string;
    user_role: string;
    path: string;
    page_name: string;
    referrer_path: string;
    device_type: string;
    duration_seconds: number;
    entered_at: string;
    last_heartbeat_at: string;
    is_live: boolean;
  }>;
  funnel: Array<{
    stage: string;
    count: number;
    pct_of_users: number;
  }>;
  locality_insights: Array<{
    id: number;
    name: string;
    slug: string;
    active_listings: number;
    verified_listings: number;
    avg_rent: number;
    enquiries: number;
    ai_searches: number;
    page_views: number;
    demand_supply_ratio: number;
    market_status: 'Undersupplied' | 'Balanced' | 'Needs Demand';
  }>;
  ai_insights: {
    total_queries: number;
    gemini_live_pct: number;
    zero_result_pct: number;
    avg_requested_budget: number;
    avg_market_rent: number;
    top_localities: Array<{ locality: string; count: number }>;
    recent_queries: Array<{
      id: string;
      user_email: string;
      raw_query: string;
      result_count: number;
      used_fallback: boolean;
      created_at: string;
    }>;
  };
  swot: {
    strengths: SwotInsight[];
    weaknesses: SwotInsight[];
    opportunities: SwotInsight[];
    risks: SwotInsight[];
  };
}

export interface AdminManagedUser {
  id: string;
  email: string;
  full_name: string;
  phone_number: string | null;
  phone_verified: boolean;
  role: 'seeker' | 'owner' | 'admin';
  is_active: boolean;
  has_habits: boolean;
  auth_method?: string;
  last_login?: string | null;
  listings_count: number;
  enquiries_count: number;
  total_visits: number;
  total_stay_seconds: number;
  last_page: string;
  last_seen_at: string | null;
  created_at: string;
}

export interface AdminManagedProperty {
  id: string;
  title: string;
  owner_email: string;
  owner_name?: string;
  owner_phone?: string | null;
  locality_name: string;
  bhk_type: string;
  monthly_rent: number;
  availability_status: 'active' | 'paused' | 'rented' | 'expired' | 'removed';
  is_verified: boolean;
  enquiries_count: number;
  saved_count: number;
  expires_at: string | null;
  created_at: string;
}

export interface AdminOperationsFeed {
  enquiries: Array<{
    id: string;
    property_title: string;
    seeker_email: string;
    status: string;
    message: string;
    created_at: string;
  }>;
  groups: Array<{
    id: string;
    name: string;
    locality_name: string;
    target_bhk: string;
    member_count: number;
    target_size: number;
    is_private: boolean;
    status: string;
    created_at: string;
  }>;
  matches: Array<{
    id: string;
    user_a: string;
    user_b: string;
    compatibility_score: number;
    is_active: boolean;
    created_at: string;
  }>;
  ai_queries: Array<{
    id: string;
    user_email: string;
    raw_query: string;
    result_count: number;
    used_fallback: boolean;
    created_at: string;
  }>;
}

export async function fetchAdminOverview(days = 14): Promise<AdminAnalyticsOverview> {
  const resp = await authorizedFetch(`/moderation/admin/overview/?days=${days}`, { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load business analytics overview.');
  return (await resp.json()) as AdminAnalyticsOverview;
}

export async function fetchAdminUsers(params?: {
  q?: string;
  role?: string;
  active?: string;
}): Promise<AdminManagedUser[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.role) qs.set('role', params.role);
  if (params?.active) qs.set('active', params.active);
  const query = qs.toString();
  const resp = await authorizedFetch(`/moderation/admin/users/${query ? `?${query}` : ''}`, {
    method: 'GET',
  });
  if (!resp.ok) throw new Error('Could not load users.');
  const data = (await resp.json()) as { results: AdminManagedUser[] };
  return data.results;
}

export async function updateAdminUser(
  userId: string,
  payload: { role?: 'seeker' | 'owner' | 'admin'; is_active?: boolean; phone_verified?: boolean }
): Promise<Partial<AdminManagedUser>> {
  const resp = await authorizedFetch(`/moderation/admin/users/${userId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Could not update user.');
  }
  return (await resp.json()) as Partial<AdminManagedUser>;
}

export async function fetchAdminProperties(params?: {
  q?: string;
  status?: string;
  verified?: string;
}): Promise<AdminManagedProperty[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.status) qs.set('status', params.status);
  if (params?.verified) qs.set('verified', params.verified);
  const query = qs.toString();
  const resp = await authorizedFetch(`/moderation/admin/properties/${query ? `?${query}` : ''}`, {
    method: 'GET',
  });
  if (!resp.ok) throw new Error('Could not load properties.');
  const data = (await resp.json()) as { results: AdminManagedProperty[] };
  return data.results;
}

export async function updateAdminProperty(
  propertyId: string,
  payload: { is_verified?: boolean; availability_status?: string; reconfirm?: boolean }
): Promise<Partial<AdminManagedProperty>> {
  const resp = await authorizedFetch(`/moderation/admin/properties/${propertyId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not update listing.');
  return (await resp.json()) as Partial<AdminManagedProperty>;
}

export async function fetchAdminOperationsFeed(): Promise<AdminOperationsFeed> {
  const resp = await authorizedFetch('/moderation/admin/operations-feed/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load operations feed.');
  return (await resp.json()) as AdminOperationsFeed;
}
