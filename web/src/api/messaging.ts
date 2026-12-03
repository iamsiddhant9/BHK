import { API_BASE_URL, authorizedFetch, getStoredTokens } from './client';
import type { PropertyItem } from './properties';

export interface ChatMessage {
  id: string;
  conversation: string;
  sender: string;
  sender_name: string;
  body: string;
  attachment_property: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ConversationItem {
  id: string;
  type: 'direct_match' | 'property_enquiry' | 'group';
  property: string | null;
  group: string | null;
  title: string;
  subtitle: string;
  peer_user_id: string | null;
  last_message: { id: string; body: string; sender: string; created_at: string } | null;
  unread_count: number;
  last_message_at: string | null;
  created_at: string;
}

export interface GroupMember {
  id: number;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  role: 'admin' | 'member';
  status: 'invited' | 'requested' | 'active' | 'left' | 'removed';
  budget_contribution: number | null;
  joined_at: string | null;
}

export interface FlatGroupItem {
  id: string;
  name: string;
  description: string;
  creator: string;
  target_city: string;
  target_localities: string[];
  target_bhk: string;
  target_size: number;
  combined_budget_min: number;
  combined_budget_max: number;
  move_in_date: string | null;
  status: string;
  is_private: boolean;
  active_member_count: number;
  my_membership_status: string | null;
  conversation_id: string | null;
  memberships: GroupMember[];
  shortlisted_properties: {
    id: number;
    property: string;
    property_detail: PropertyItem;
    notes: string;
  }[];
  created_at: string;
}

export interface PropertyEnquiryItem {
  id: string;
  property: string;
  property_title: string;
  seeker: string;
  seeker_name: string;
  owner_name: string;
  group: string | null;
  message: string;
  preferred_visit_date: string | null;
  status: 'pending' | 'responded' | 'visit_scheduled' | 'declined' | 'closed';
  conversation_id: string | null;
  created_at: string;
}

export function getWebSocketUrl(conversationId: string): string | null {
  const tokens = getStoredTokens();
  if (!tokens) return null;
  const httpBase = API_BASE_URL.replace(/\/api\/v1$/, '');
  const wsBase = httpBase.replace(/^http/, 'ws');
  return `${wsBase}/ws/chats/${conversationId}/?token=${encodeURIComponent(tokens.access)}`;
}

export async function fetchConversations(): Promise<ConversationItem[]> {
  const resp = await authorizedFetch('/messages/conversations/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load conversations.');
  const data = (await resp.json()) as { results: ConversationItem[] };
  return data.results;
}

export async function openMatchConversation(peerUserId: string): Promise<ConversationItem> {
  const resp = await authorizedFetch('/messages/conversations/', {
    method: 'POST',
    body: JSON.stringify({ peer_user_id: peerUserId }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Could not open conversation.');
  }
  return (await resp.json()) as ConversationItem;
}

export async function fetchMessages(conversationId: string): Promise<ChatMessage[]> {
  const resp = await authorizedFetch(`/messages/conversations/${conversationId}/messages/`, {
    method: 'GET',
  });
  if (!resp.ok) throw new Error('Could not load messages.');
  const data = (await resp.json()) as { results: ChatMessage[] };
  return data.results;
}

export async function sendMessageRest(
  conversationId: string,
  body: string
): Promise<ChatMessage> {
  const resp = await authorizedFetch(`/messages/conversations/${conversationId}/messages/`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Message could not be sent.');
  }
  return (await resp.json()) as ChatMessage;
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await authorizedFetch(`/messages/conversations/${conversationId}/read/`, { method: 'POST' });
}

export async function blockUser(userId: string): Promise<void> {
  const resp = await authorizedFetch(`/messages/block/${userId}/`, { method: 'POST' });
  if (!resp.ok) throw new Error('Could not block user.');
}

export async function createPropertyEnquiry(
  propertyId: string,
  payload: { message: string; preferred_visit_date?: string | null; group_id?: string | null }
): Promise<PropertyEnquiryItem> {
  const resp = await authorizedFetch(`/properties/${propertyId}/enquiries/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Could not send enquiry.');
  }
  return (await resp.json()) as PropertyEnquiryItem;
}

export async function fetchEnquiries(): Promise<PropertyEnquiryItem[]> {
  const resp = await authorizedFetch('/properties/enquiries/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load enquiries.');
  const data = (await resp.json()) as { results: PropertyEnquiryItem[] };
  return data.results;
}

export async function updateEnquiryStatus(
  enquiryId: string,
  status: PropertyEnquiryItem['status']
): Promise<PropertyEnquiryItem> {
  const resp = await authorizedFetch(`/properties/enquiries/${enquiryId}/`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (!resp.ok) throw new Error('Could not update enquiry status.');
  return (await resp.json()) as PropertyEnquiryItem;
}

export async function fetchGroups(): Promise<FlatGroupItem[]> {
  const resp = await authorizedFetch('/groups/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load groups.');
  const data = (await resp.json()) as { results: FlatGroupItem[] };
  return data.results;
}

export async function createGroup(payload: {
  name: string;
  description?: string;
  target_localities: string[];
  target_bhk: string;
  target_size: number;
  combined_budget_max: number;
  creator_budget_contribution?: number;
  is_private: boolean;
}): Promise<FlatGroupItem> {
  const resp = await authorizedFetch('/groups/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not create group.');
  return (await resp.json()) as FlatGroupItem;
}

export async function joinGroup(groupId: string): Promise<FlatGroupItem> {
  const resp = await authorizedFetch(`/groups/${groupId}/join/`, { method: 'POST', body: '{}' });
  if (!resp.ok) throw new Error('Could not join group.');
  return (await resp.json()) as FlatGroupItem;
}

export async function respondToGroup(
  groupId: string,
  payload: { action: 'accept' | 'reject'; member_user_id?: string }
): Promise<FlatGroupItem> {
  const resp = await authorizedFetch(`/groups/${groupId}/respond/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error('Could not update group membership.');
  return (await resp.json()) as FlatGroupItem;
}

export async function inviteToGroup(
  groupId: string,
  userId: string,
  budgetContribution?: number
): Promise<FlatGroupItem> {
  const resp = await authorizedFetch(`/groups/${groupId}/invite/`, {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, budget_contribution: budgetContribution }),
  });
  if (!resp.ok) throw new Error('Could not send invitation.');
  return (await resp.json()) as FlatGroupItem;
}

export async function fetchGroupRecommendedProperties(
  groupId: string
): Promise<PropertyItem[]> {
  const resp = await authorizedFetch(`/groups/${groupId}/recommended-properties/`, {
    method: 'GET',
  });
  if (!resp.ok) throw new Error('Could not load group properties.');
  const data = (await resp.json()) as { results: PropertyItem[] };
  return data.results;
}
