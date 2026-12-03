import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizedFetch, clearStoredTokens, setStoredTokens } from './client';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
}

describe('authorizedFetch JWT refresh flow', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    clearStoredTokens();
  });

  it('refreshes expired access token and retries request', async () => {
    setStoredTokens({ access: 'expired-access', refresh: 'valid-refresh' });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ status: 401, ok: false } as Response)
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        text: async () => JSON.stringify({ access: 'new-access', refresh: 'new-refresh' }),
      } as Response)
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ email: 'aarav@example.com' }),
      } as Response);

    const resp = await authorizedFetch('/users/me/', { method: 'GET' });
    expect(resp.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    fetchSpy.mockRestore();
  });

  it('throws when no tokens are stored', async () => {
    await expect(authorizedFetch('/users/me/')).rejects.toThrow('Authentication required.');
  });
});
