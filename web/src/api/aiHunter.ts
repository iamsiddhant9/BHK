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
