import assert from 'node:assert/strict';
import test from 'node:test';

const storedValues = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => storedValues.get(key) ?? null,
    setItem: (key: string, value: string) => storedValues.set(key, value),
    removeItem: (key: string) => storedValues.delete(key),
  },
});

const { api, clearAuthToken, setAuthToken } = await import('./api');

test('API client uses the current token after switching accounts and signing out', () => {
  api.setToken('admin-token');
  setAuthToken('requester-club-token');
  assert.equal(api.getToken(), 'requester-club-token');

  clearAuthToken();
  assert.equal(api.getToken(), null);
});
