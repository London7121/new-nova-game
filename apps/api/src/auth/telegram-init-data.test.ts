import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  dataCheckString,
  initDataSecretKey,
  signInitData,
  verifyInitData,
} from './telegram-init-data.js';

const BOT_TOKEN = '123456789:AAEhBP0av28d2nBNxAo6w1v5yC9cNkCxCbE';
const NOW = new Date('2026-12-22T10:00:00Z');
const nowSeconds = String(Math.floor(NOW.getTime() / 1000));
const user = JSON.stringify({
  id: 42,
  first_name: 'Kamol',
  username: 'kamol',
  language_code: 'uz',
});

const options = { botToken: BOT_TOKEN, maxAgeSeconds: 3600, now: NOW };

function signed(overrides: Record<string, string> = {}): string {
  return signInitData(
    { auth_date: nowSeconds, query_id: 'AAH-test', user, ...overrides },
    BOT_TOKEN,
  );
}

describe('verifyInitData', () => {
  it('accepts correctly signed, fresh init data', () => {
    const result = verifyInitData(signed(), options);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.user).toMatchObject({ id: 42, first_name: 'Kamol', username: 'kamol' });
    expect(result.data.authDate.toISOString()).toBe(NOW.toISOString());
    expect(result.data.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('follows the Telegram algorithm exactly (independent re-implementation)', () => {
    const params = new URLSearchParams({ user, auth_date: nowSeconds, signature: 'abc' });
    const check = ['auth_date=' + nowSeconds, 'signature=abc', 'user=' + user].join('\n');
    expect(dataCheckString(params)).toBe(check);
    const secret = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    expect(initDataSecretKey(BOT_TOKEN).equals(secret)).toBe(true);
    params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
    expect(verifyInitData(params.toString(), options).ok).toBe(true);
  });

  it('rejects a tampered field', () => {
    const tampered = signed().replace('Kamol', 'Mallory');
    expect(verifyInitData(tampered, options)).toMatchObject({ ok: false, reason: 'INVALID' });
  });

  it('rejects data signed with another bot token', () => {
    const other = signInitData(
      { auth_date: nowSeconds, user },
      '987654321:BBEhBP0av28d2nBNxAo6w1v5yC9cNkCxCbE',
    );
    expect(verifyInitData(other, options)).toMatchObject({ ok: false, reason: 'INVALID' });
  });

  it('rejects missing, malformed or duplicated hashes', () => {
    expect(verifyInitData(`auth_date=${nowSeconds}`, options).ok).toBe(false);
    expect(verifyInitData(`${signed()}&hash=${'0'.repeat(64)}`, options).ok).toBe(false);
    expect(verifyInitData('hash=xyz', options).ok).toBe(false);
    expect(verifyInitData('', options).ok).toBe(false);
  });

  it('rejects stale init data as EXPIRED', () => {
    const old = signed({ auth_date: String(Number(nowSeconds) - 3601) });
    expect(verifyInitData(old, options)).toMatchObject({ ok: false, reason: 'EXPIRED' });
  });

  it('rejects an auth_date far in the future', () => {
    const future = signed({ auth_date: String(Number(nowSeconds) + 3600) });
    expect(verifyInitData(future, options)).toMatchObject({ ok: false, reason: 'INVALID' });
  });

  it('rejects bots and malformed users even when signed', () => {
    const bot = signed({ user: JSON.stringify({ id: 1, first_name: 'B', is_bot: true }) });
    expect(verifyInitData(bot, options).ok).toBe(false);
    expect(verifyInitData(signed({ user: '{not json' }), options).ok).toBe(false);
    expect(
      verifyInitData(signed({ user: JSON.stringify({ id: -5, first_name: 'X' }) }), options).ok,
    ).toBe(false);
  });

  it('exposes start_param for deep links', () => {
    const result = verifyInitData(signed({ start_param: 'ref_abc' }), options);
    expect(result.ok && result.data.startParam).toBe('ref_abc');
  });
});
