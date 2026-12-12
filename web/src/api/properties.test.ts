import { describe, expect, it, vi } from 'vitest';
import { fetchProperties, formatBhkLabel, formatINR } from './properties';

describe('properties API & formatters', () => {
  it('formats BHK labels and INR values cleanly', () => {
    expect(formatBhkLabel('pg')).toBe('PG');
    expect(formatBhkLabel('2bhk')).toBe('2 BHK');
    expect(formatINR(11400)).toBe('₹11,400');
  });

  it('passes query parameters when fetching properties', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ count: 0, next: null, previous: null, results: [] }),
    } as Response);

    await fetchProperties({
      locality: 'nerul',
      bhk_type: '2bhk',
      preferred_gender: 'female',
      max_rent: '20000',
    });
    const calledUrl = String(fetchSpy.mock.calls[0][0]);
    expect(calledUrl).toContain('locality=nerul');
    expect(calledUrl).toContain('bhk_type=2bhk');
    expect(calledUrl).toContain('preferred_gender=female');
    expect(calledUrl).toContain('max_rent=20000');
    fetchSpy.mockRestore();
  });
});
