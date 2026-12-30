import { describe, expect, it, vi } from 'vitest';
import { formatDuration } from '../components/AdminCharts';
import { parseListingWithAI, runAIFlatHunter } from './aiHunter';
import { clearStoredTokens, setStoredTokens } from './client';
import { fetchCostBreakdown, sendPageTelemetry } from './moderation';

describe('AI Flat Hunter and Rental Cost API clients', () => {
  it('posts natural language query to AI Flat Hunter endpoint', async () => {
    const mockResp = {
      query: '2BHK in Nerul under 10000',
      used_fallback: true,
      extracted_criteria: {
        localities: ['nerul'],
        max_budget: 10000,
        budget_scope: 'per_person',
        bhk_types: ['2bhk'],
        furnishing_status: null,
        preferred_tenant_type: null,
        move_in_date: null,
        ready_to_move: false,
        needs_flatmate: false,
        flatmate_count: null,
        nearby_landmark: null,
        lifestyle_keywords: [],
      },
      count: 0,
      results: [],
      empty_state_message: 'No active flats found.',
      suggested_flatmates: [],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockResp,
    } as Response);

    const res = await runAIFlatHunter('2BHK in Nerul under 10000');
    expect(res.extracted_criteria.localities).toEqual(['nerul']);
    expect(res.empty_state_message).toBe('No active flats found.');
    fetchSpy.mockRestore();
  });

  it('fetches split-count rental cost breakdown', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        occupant_divisor: 3,
        monthly_rent_share: 10000,
        maintenance_share: 1000,
        utilities_estimate_share: 900,
        total_estimated_monthly_per_person: 11900,
        deposit_share: 30000,
        brokerage_share: 5000,
        moving_and_other_share: 1500,
        total_initial_payment_per_person: 46500,
      }),
    } as Response);

    const breakdown = await fetchCostBreakdown('prop-123', 3);
    expect(breakdown.total_initial_payment_per_person).toBe(46500);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('split_count=3');
    fetchSpy.mockRestore();
  });

  it('sends page dwell telemetry and formats durations cleanly', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ visit_id: 'visit-abc', duration_seconds: 45 }),
    } as Response);

    const res = await sendPageTelemetry({
      session_id: 'sess-123',
      path: '/flats',
      page_name: 'Flats Discovery',
      device_type: 'desktop',
      event_type: 'heartbeat',
      duration_seconds: 45,
    });
    expect(res?.visit_id).toBe('visit-abc');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/moderation/telemetry/page-visit/');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(135)).toBe('2m 15s');
    fetchSpy.mockRestore();
  });

  it('extracts structured listing fields from an owner description', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
    setStoredTokens({ access: 'test-access', refresh: 'test-refresh' });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        used_fallback: false,
        extracted: {
          title: '2 BHK in Sector 3, Kharghar',
          locality_slug: 'kharghar',
          address_line: 'Sector 3, Kharghar',
          nearby_landmark: 'Bharati Vidyapeeth College',
          bhk_type: '2bhk',
          property_type: 'apartment',
          furnishing_status: 'fully_furnished',
          monthly_rent: 8500,
          rent_basis: 'per_room',
          security_deposit: 20000,
          maintenance_monthly: null,
          brokerage_amount: 0,
          electricity_arrangement: null,
          available_rooms: 2,
          total_rooms: 2,
          max_occupants: 2,
          preferred_gender: 'female',
          preferred_tenant_type: 'students',
          available_from: null,
          house_rules: ['No smoking or drinking'],
          amenity_slugs: ['fridge', 'geyser', 'wifi'],
        },
      }),
    } as Response);

    const res = await parseListingWithAI('2BHK Sector 3 Kharghar girls 8500 per person');
    expect(res.extracted.locality_slug).toBe('kharghar');
    expect(res.extracted.monthly_rent).toBe(8500);
    expect(res.extracted.preferred_gender).toBe('female');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/ai/parse-listing/');
    fetchSpy.mockRestore();
    clearStoredTokens();
    vi.unstubAllGlobals();
  });
});
