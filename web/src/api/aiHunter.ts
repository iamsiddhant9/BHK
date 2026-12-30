import { API_BASE_URL, authorizedFetch, getStoredTokens } from './client';
import type { SeekerCard } from './flatmates';
import type { PropertyItem } from './properties';

export interface ExtractedRequirements {
  localities: string[];
  max_budget: number | null;
  budget_scope: 'per_person' | 'entire_flat';
  bhk_types: string[];
  furnishing_status: string | null;
  preferred_tenant_type: string | null;
  move_in_date: string | null;
  ready_to_move: boolean;
  needs_flatmate: boolean;
  flatmate_count: number | null;
  nearby_landmark: string | null;
  lifestyle_keywords: string[];
}

export interface AIRecommendedProperty extends PropertyItem {
  match_score: number;
  recommendation_reason: string;
}

export interface AIFlatHunterResponse {
  query: string;
  used_fallback: boolean;
  extracted_criteria: ExtractedRequirements;
  count: number;
  results: AIRecommendedProperty[];
  empty_state_message: string | null;
  suggested_flatmates: SeekerCard[];
}

export async function runAIFlatHunter(query: string): Promise<AIFlatHunterResponse> {
  let resp: Response;
  if (getStoredTokens()) {
    resp = await authorizedFetch('/ai/flat-hunter/', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  } else {
    resp = await fetch(`${API_BASE_URL}/ai/flat-hunter/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
    });
  }

  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { detail?: string; query?: string[] };
    throw new Error(err.query?.[0] || err.detail || 'AI search failed.');
  }
  return (await resp.json()) as AIFlatHunterResponse;
}

export interface ExtractedListingDraft {
  title: string | null;
  locality_slug: string | null;
  address_line: string | null;
  nearby_landmark: string | null;
  bhk_type: 'pg' | '1rk' | '1bhk' | '2bhk' | '3bhk' | '4bhk_plus' | null;
  property_type: 'apartment' | 'independent_house' | 'villa' | 'pg_coliving' | null;
  furnishing_status: 'unfurnished' | 'semi_furnished' | 'fully_furnished' | null;
  monthly_rent: number | null;
  rent_basis: 'per_room' | 'entire_flat' | null;
  security_deposit: number | null;
  maintenance_monthly: number | null;
  brokerage_amount: number | null;
  electricity_arrangement: 'actual_meter' | 'included' | 'shared_split' | null;
  available_rooms: number | null;
  total_rooms: number | null;
  max_occupants: number | null;
  preferred_gender: 'any' | 'male' | 'female' | null;
  preferred_tenant_type: 'any' | 'students' | 'working_professionals' | 'family' | null;
  available_from: string | null;
  house_rules: string[];
  amenity_slugs: string[];
}

export interface AIParseListingResponse {
  used_fallback: boolean;
  extracted: ExtractedListingDraft;
}

export async function parseListingWithAI(description: string): Promise<AIParseListingResponse> {
  const resp = await authorizedFetch('/ai/parse-listing/', {
    method: 'POST',
    body: JSON.stringify({ description }),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as {
      detail?: string;
      description?: string[];
    };
    throw new Error(err.description?.[0] || err.detail || 'Could not extract listing details.');
  }
  return (await resp.json()) as AIParseListingResponse;
}
