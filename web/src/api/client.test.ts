import { describe, expect, it, vi } from 'vitest';
import { fetchApiHealth, normalizeApiBaseUrl } from './client';

describe('normalizeApiBaseUrl', () => {
  it('defaults to localhost when empty', () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('http://localhost:8000/api/v1');
    expect(normalizeApiBaseUrl('   ')).toBe('http://localhost:8000/api/v1');
  });

  it('appends /api/v1 and https:// when missing', () => {
    expect(normalizeApiBaseUrl('https://bhk-tpxh.onrender.com')).toBe(
      'https://bhk-tpxh.onrender.com/api/v1'
    );
    expect(normalizeApiBaseUrl('https://bhk-tpxh.onrender.com/')).toBe(
      'https://bhk-tpxh.onrender.com/api/v1'
    );
    expect(normalizeApiBaseUrl('bhk-tpxh.onrender.com')).toBe(
      'https://bhk-tpxh.onrender.com/api/v1'
    );
  });

  it('preserves existing /api/v1 suffix', () => {
    expect(normalizeApiBaseUrl('https://bhk-tpxh.onrender.com/api/v1/')).toBe(
      'https://bhk-tpxh.onrender.com/api/v1'
    );
  });
});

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
