import { useCallback, useEffect, useRef, useState } from 'react';

import type { HomeResponse } from '@afterworld/shared';

import { nextDueAt } from './base.js';
import { api } from './session.js';

const POLL_MS = 30_000;
/** Ask a moment after a job falls due, so the server has finished it. */
const DUE_SLACK_MS = 400;

/**
 * The player's base, kept fresh: reloaded every 30 s and right after the next
 * job falls due. The server settles production on every read.
 */
export function useHome(enabled: boolean) {
  const [home, setHome] = useState<HomeResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const timer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      setHome(await api.getHome());
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const poll = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(poll);
  }, [enabled, refresh]);

  useEffect(() => {
    window.clearTimeout(timer.current);
    const due = home ? nextDueAt(home) : null;
    if (due === null) return;
    const wait = Math.max(0, due - Date.now()) + DUE_SLACK_MS;
    timer.current = window.setTimeout(() => void refresh(), wait);
    return () => window.clearTimeout(timer.current);
  }, [home, refresh]);

  return { home, error, refresh, setHome };
}

/** Re-renders every second while `active`, for countdowns. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [active]);
  return now;
}
