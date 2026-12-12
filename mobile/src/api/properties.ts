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
}

export interface CostSummary {
  occupant_divisor: number;
  monthly_rent_share: number;
  maintenance_share: number;
  utilities_estimate_share: number;
  total_estimated_monthly_per_person: number;
  deposit_share: number;
  brokerage_share: number;
  moving_and_other_share: number;
  total_initial_payment_per_person: number;
}

export const DEFAULT_CONTACT_PHONE = '+91 96992 01559';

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
  available_rooms: number;
  total_rooms: number;
  max_occupants: number;
  preferred_gender?: string;
  house_rules: string[];
  locality: Locality;
  display_address: string;
  nearby_landmark: string;
  latitude: number;
  longitude: number;
  amenities: PropertyAmenity[];
  images: PropertyImage[];
  video_url?: string | null;
  availability_status: 'active' | 'paused' | 'rented' | 'expired' | 'removed';
  is_verified: boolean;
  last_confirmed_at: string;
  is_saved: boolean;
  cost_summary: CostSummary;
  owner_summary: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    is_verified: boolean;
    contact_phone?: string;
  };
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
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
  const tokens = await getStoredTokens();
  if (tokens) {
    try {
      return await authorizedFetch(path, { method: 'GET' });
    } catch {
      // Fall back to public fetch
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

export async function fetchSavedProperties(): Promise<PaginatedResponse<PropertyItem>> {
  const resp = await authorizedFetch('/properties/saved/', { method: 'GET' });
  if (!resp.ok) throw new Error('Could not load saved flats.');
  return (await resp.json()) as PaginatedResponse<PropertyItem>;
}

export async function fetchProperties(params: {
  q?: string;
  locality?: string;
  bhk_type?: string;
  preferred_gender?: string;
  max_rent?: string;
} = {}): Promise<PaginatedResponse<PropertyItem>> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.locality) search.set('locality', params.locality);
  if (params.bhk_type) search.set('bhk_type', params.bhk_type);
  if (params.preferred_gender) search.set('preferred_gender', params.preferred_gender);
  if (params.max_rent) search.set('max_rent', params.max_rent);
  const qs = search.toString();
  const resp = await optionalAuthFetch(`/properties/${qs ? `?${qs}` : ''}`);
  if (!resp.ok) throw new Error('Could not load properties.');
  return (await resp.json()) as PaginatedResponse<PropertyItem>;
}

export async function fetchPropertyDetail(id: string): Promise<PropertyItem> {
  const resp = await optionalAuthFetch(`/properties/${id}/`);
  if (!resp.ok) throw new Error('Listing not found.');
  return (await resp.json()) as PropertyItem;
}

export async function toggleSavedProperty(id: string, currentlySaved: boolean): Promise<boolean> {
  const resp = await authorizedFetch(`/properties/${id}/save/`, {
    method: currentlySaved ? 'DELETE' : 'POST',
  });
  if (!resp.ok) throw new Error('Could not update bookmark.');
  const data = (await resp.json()) as { saved: boolean };
  return data.saved;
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
  if (!resp.ok) throw new Error('Could not create listing.');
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
  if (!resp.ok) throw new Error('Could not update listing.');
  return (await resp.json()) as PropertyItem;
}

export async function uploadPropertyImage(
  propertyId: string,
  asset: { uri: string; name?: string; mimeType?: string },
  isPrimary = false
): Promise<PropertyImage> {
  const formData = new FormData();
  formData.append('image', {
    uri: asset.uri,
    name: asset.name || 'property.jpg',
    type: asset.mimeType || 'image/jpeg',
  } as unknown as Blob);
  formData.append('is_primary', String(isPrimary));
  const resp = await authorizedFetch(`/properties/${propertyId}/images/`, {
    method: 'POST',
    body: formData,
  });
  if (!resp.ok) throw new Error('Property image upload failed.');
  return (await resp.json()) as PropertyImage;
}
