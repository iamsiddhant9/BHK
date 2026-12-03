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
  const tokens = await getStoredTokens();
  const resp = tokens
    ? await authorizedFetch('/ai/flat-hunter/', {
        method: 'POST',
        body: JSON.stringify({ query }),
      })
    : await fetch(`${API_BASE_URL}/ai/flat-hunter/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query }),
      });

  if (!resp.ok) {
    throw new Error('AI Flat Hunter search failed.');
  }
  return (await resp.json()) as AIFlatHunterResponse;
}
