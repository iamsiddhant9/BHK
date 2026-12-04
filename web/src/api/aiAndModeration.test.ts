import { describe, expect, it, vi } from 'vitest';
import { formatDuration } from '../components/AdminCharts';
import { runAIFlatHunter } from './aiHunter';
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
});
