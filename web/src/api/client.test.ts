import { describe, expect, it, vi } from 'vitest';
import { fetchApiHealth } from './client';

describe('fetchApiHealth', () => {
  it('parses healthy backend response', async () => {
    const mockPayload = {
      status: 'ok',
      service: 'bhk-backend',
      version: '1.0.0',
      database: 'ok',
      postgis: 'ok',
      redis: 'ok',
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockPayload,
    } as Response);

    const result = await fetchApiHealth();
    expect(result).toEqual(mockPayload);
    fetchSpy.mockRestore();
  });

  it('throws on non-ok response', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 503,
    } as Response);

    await expect(fetchApiHealth()).rejects.toThrow('Health check failed with status 503');
    fetchSpy.mockRestore();
  });
});
