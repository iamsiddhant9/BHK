import { API_BASE_URL, authorizedFetch, getStoredTokens } from './client';

export interface Locality {
  id: number;
  city: string;
  state: string;
  name: string;
  slug: string;
  latitude: number;
  longitude: number;
}

export interface PropertyAmenity {
  id: number;
  slug: string;
  name: string;
  category: string;
}

export interface PropertyImage {
  id: string;
  image_url: string;
  caption: string;
  display_order: number;
  is_primary: boolean;
  created_at: string;
}

export interface CostSummary {
  occupant_divisor: number;
  monthly_rent_flat?: number;
  monthly_rent_share: number;
  maintenance_flat?: number;
  maintenance_share: number;
  electricity_flat_estimate?: number;
  electricity_share?: number;
  wifi_flat_estimate?: number;
  wifi_share?: number;
  utilities_estimate_share: number;
  total_monthly_flat_cost?: number;
  total_estimated_monthly_per_person: number;
  security_deposit_flat?: number;
  deposit_share: number;
  brokerage_flat?: number;
  brokerage_share: number;
  moving_and_other_flat?: number;
  moving_and_other_share: number;
  total_initial_payment_flat?: number;
  total_initial_payment_per_person: number;
}

export const DEFAULT_CONTACT_PHONE = '+91 96992 01559';

export interface PropertyOwnerSummary {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  contact_phone?: string;
}

export interface PropertyItem {
  id: string;
  title: string;
  description: string;
  property_type: string;
  bhk_type: string;
  furnishing_status: string;
  monthly_rent: number;
  rent_basis: 'entire_flat' | 'per_room';
  security_deposit: number;
  maintenance_monthly: number;
  brokerage_amount: number;
  electricity_arrangement: string;
  electricity_monthly_estimate: number;
  wifi_monthly_estimate: number;
  estimated_moving_cost: number;
  other_onetime_charges: number;
  available_rooms: number;
  total_rooms: number;
  current_occupants: number;
  max_occupants: number;
  preferred_tenant_type: string;
  preferred_gender: string;
  house_rules: string[];
  locality: Locality;
  display_address: string;
  approximate_location_label: string;
  nearby_landmark: string;
  latitude: number;
  longitude: number;
  show_exact_location: boolean;
  amenities: PropertyAmenity[];
  images: PropertyImage[];
  video_url?: string | null;
  availability_status: 'active' | 'paused' | 'rented' | 'expired' | 'removed';
  is_verified: boolean;
  available_from: string;
  last_confirmed_at: string;
  expires_at: string | null;
  created_at: string;
  distance_km: number | null;
  is_saved: boolean;
  cost_summary: CostSummary;
  owner_summary: PropertyOwnerSummary;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PropertySearchParams {
  q?: string;
  locality?: string;
  bhk_type?: string;
  furnishing_status?: string;
  preferred_gender?: string;
  max_rent?: string;
  ordering?: string;
  page?: number;
}

export function formatBhkLabel(bhk: string): string {
  const map: Record<string, string> = {
    'pg': 'PG',
    '1rk': '1 RK',
    '1bhk': '1 BHK',
    '2bhk': '2 BHK',
    '3bhk': '3 BHK',
    '4bhk_plus': '4+ BHK',
  };
  return map[bhk] || bhk.toUpperCase();
}

export function formatFurnishingLabel(status: string): string {
  const map: Record<string, string> = {
    fully_furnished: 'Fully furnished',
    semi_furnished: 'Semi-furnished',
    unfurnished: 'Unfurnished',
  };
  return map[status] || status;
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

async function optionalAuthFetch(path: string): Promise<Response> {
  if (getStoredTokens()) {
    try {
      return await authorizedFetch(path, { method: 'GET' });
    } catch {
      // Fallback to public fetch if token cleared
    }
  }
  return fetch(`${API_BASE_URL}${path}`, { headers: { Accept: 'application/json' } });
}

export async function fetchLocalities(): Promise<Locality[]> {
  const resp = await fetch(`${API_BASE_URL}/properties/localities/`);
  if (!resp.ok) throw new Error('Could not load localities.');
  return (await resp.json()) as Locality[];
}

export async function fetchAmenities(): Promise<PropertyAmenity[]> {
  const resp = await fetch(`${API_BASE_URL}/properties/amenities/`);
  if (!resp.ok) throw new Error('Could not load amenities.');
  return (await resp.json()) as PropertyAmenity[];
}

export async function fetchProperties(
  params: PropertySearchParams = {}
): Promise<PaginatedResponse<PropertyItem>> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.locality) search.set('locality', params.locality);
  if (params.bhk_type) search.set('bhk_type', params.bhk_type);
  if (params.furnishing_status) search.set('furnishing_status', params.furnishing_status);
  if (params.preferred_gender) search.set('preferred_gender', params.preferred_gender);
  if (params.max_rent) search.set('max_rent', params.max_rent);
  if (params.ordering) search.set('ordering', params.ordering);
  if (params.page && params.page > 1) search.set('page', String(params.page));

  const qs = search.toString();
  const resp = await optionalAuthFetch(`/properties/${qs ? `?${qs}` : ''}`);
  if (!resp.ok) throw new Error('Could not load properties.');
  return (await resp.json()) as PaginatedResponse<PropertyItem>;
}

export async function fetchPropertyDetail(id: string): Promise<PropertyItem> {
  const resp = await optionalAuthFetch(`/properties/${id}/`);
  if (!resp.ok) throw new Error('Property listing not found.');
  return (await resp.json()) as PropertyItem;
}

export async function toggleSavedProperty(id: string, currentlySaved: boolean): Promise<boolean> {
  const resp = await authorizedFetch(`/properties/${id}/save/`, {
    method: currentlySaved ? 'DELETE' : 'POST',
  });
  if (!resp.ok) throw new Error('Could not update saved listing.');
  const data = (await resp.json()) as { saved: boolean };
  return data.saved;
}

export async function fetchSavedProperties(): Promise<PaginatedResponse<PropertyItem>> {
  const resp = await authorizedFetch('/properties/saved/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load saved listings.');
  return (await resp.json()) as PaginatedResponse<PropertyItem>;
}

export async function fetchMyProperties(): Promise<PaginatedResponse<PropertyItem>> {
  const resp = await authorizedFetch('/properties/mine/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load your listings.');
  return (await resp.json()) as PaginatedResponse<PropertyItem>;
}

export async function createProperty(payload: Record<string, unknown>): Promise<PropertyItem> {
  const resp = await authorizedFetch('/properties/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const firstMsg = Object.values(err)[0];
    throw new Error(
      Array.isArray(firstMsg) ? String(firstMsg[0]) : String(err.detail || 'Could not create listing.')
    );
  }
  return (await resp.json()) as PropertyItem;
}

export async function updatePropertyStatus(
  id: string,
  availability_status: PropertyItem['availability_status']
): Promise<PropertyItem> {
  const resp = await authorizedFetch(`/properties/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify({ availability_status }),
  });
  if (!resp.ok) throw new Error('Could not update listing status.');
  return (await resp.json()) as PropertyItem;
}

export async function uploadPropertyImage(
  id: string,
  file: File,
  isPrimary = false
): Promise<PropertyImage> {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('is_primary', String(isPrimary));
  const resp = await authorizedFetch(`/properties/${id}/images/`, {
    method: 'POST',
    body: formData,
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Image upload failed.');
  }
  return (await resp.json()) as PropertyImage;
}

export async function uploadPropertyVideo(id: string, file: File): Promise<PropertyItem> {
  const formData = new FormData();
  formData.append('video', file);
  const resp = await authorizedFetch(`/properties/${id}/video/`, {
    method: 'POST',
    body: formData,
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string };
    throw new Error(err.detail || 'Video upload failed.');
  }
  return (await resp.json()) as PropertyItem;
}
