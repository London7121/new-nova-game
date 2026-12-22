import { ApiClient, type KeyValueStorage } from './client.js';
import { getWebApp } from './telegram.js';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

/** Some WebViews throw on localStorage access; fall back to memory for that launch. */
function safeStorage(): KeyValueStorage {
  try {
    const probe = '__afterworld_probe__';
    window.localStorage.setItem(probe, probe);
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
      removeItem: (key) => void memory.delete(key),
    };
  }
}

/** The single API client of the Mini App. */
export const api = new ApiClient({
  baseUrl: API_BASE_URL,
  initData: () => getWebApp()?.initData ?? '',
  storage: safeStorage(),
});
