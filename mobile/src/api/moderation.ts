import { API_BASE_URL, authorizedFetch } from './client';
import type { CostSummary, PropertyItem } from './properties';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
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

export async function requestVerification(propertyId: string): Promise<void> {
  const resp = await authorizedFetch('/moderation/verifications/request/', {
    method: 'POST',
    body: JSON.stringify({
      property_id: propertyId,
      verification_type: 'document',
      evidence_notes: 'Submitted via mobile owner screen',
    }),
  });
  if (!resp.ok) throw new Error('Verification request failed.');
}

export async function submitPropertyReport(propertyId: string, reason: string): Promise<void> {
  const resp = await authorizedFetch('/moderation/reports/', {
    method: 'POST',
    body: JSON.stringify({ target_type: 'property', target_id: propertyId, reason }),
  });
  if (!resp.ok) throw new Error('Could not submit report.');
}

export async function fetchNotifications(): Promise<{
  unread_count: number;
  results: NotificationItem[];
}> {
  const resp = await authorizedFetch('/notifications/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load notifications.');
  return (await resp.json()) as { unread_count: number; results: NotificationItem[] };
}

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

export interface AdminUserItem {
  id: string;
  email: string;
  full_name: string;
  role: 'seeker' | 'owner' | 'admin';
  is_active: boolean;
  auth_method?: string;
  last_login?: string | null;
  total_visits: number;
  last_page: string;
  created_at: string;
}

export async function markAllNotificationsRead(): Promise<void> {
  await authorizedFetch('/notifications/read-all/', { method: 'POST', body: '{}' });
}

export async function registerDeviceToken(
  token: string,
  platform: 'android' | 'ios' | 'web' = 'android'
): Promise<void> {
  const resp = await authorizedFetch('/notifications/devices/', {
    method: 'POST',
    body: JSON.stringify({ token, platform }),
  });
  if (!resp.ok) throw new Error('Could not register device token.');
}

export async function fetchAdminActivity(): Promise<AdminActivitySummary> {
  const resp = await authorizedFetch('/moderation/admin/activity/', { method: 'GET' });
  if (!resp.ok) throw new Error('Admin access required.');
  return (await resp.json()) as AdminActivitySummary;
}

export async function fetchAdminUsers(): Promise<AdminUserItem[]> {
  const resp = await authorizedFetch('/moderation/admin/users/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load signed-in accounts.');
  const data = (await resp.json()) as { results: AdminUserItem[] };
  return data.results;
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
