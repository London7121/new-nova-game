import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  authResponseSchema,
  errorEnvelopeSchema,
  meResponseSchema,
  successEnvelopeSchema,
} from '@afterworld/shared';

import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { signInitData } from './telegram-init-data.js';

const authEnvelope = successEnvelopeSchema(authResponseSchema);
const meEnvelope = successEnvelopeSchema(meResponseSchema);

let launch = 0;
/** Fresh, correctly signed init data, as Telegram would issue on each Mini App launch. */
function initDataFor(
  user: { id: number; first_name: string; username?: string; language_code?: string },
  authDate = Math.floor(Date.now() / 1000),
): string {
  launch += 1;
  return signInitData(
    { auth_date: String(authDate), query_id: `AAH-launch-${launch}`, user: JSON.stringify(user) },
    process.env['TELEGRAM_BOT_TOKEN'] ?? '',
  );
}

describe('integration: Telegram auth, sessions and profile', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  const http = () => request(app.getHttpServer());

  const login = async (user: Parameters<typeof initDataFor>[0]) => {
    const res = await http()
      .post('/api/v1/auth/telegram')
      .send({ initData: initDataFor(user) })
      .expect(200);
    return authEnvelope.parse(res.body).data;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // TRUNCATE does not fire the append-only row trigger on audit_logs.
    await prisma.$executeRawUnsafe(
      'TRUNCATE users, player_profiles, auth_sessions, idempotency_records, audit_logs CASCADE',
    );
    await redis.client.flushdb();
  });

  describe('POST /auth/telegram', () => {
    it('creates the account and an empty profile on first login', async () => {
      const auth = await login({
        id: 1001,
        first_name: 'Kamol',
        username: 'kamol',
        language_code: 'uz',
      });

      expect(auth.isNewUser).toBe(true);
      expect(auth.me.user).toMatchObject({
        firstName: 'Kamol',
        telegramUsername: 'kamol',
        language: 'uz',
      });
      expect(auth.me.profile).toMatchObject({ displayName: null, level: 1, creationXp: 0 });
      expect(await prisma.auditLog.count({ where: { action: 'user.created' } })).toBe(1);
    });

    it('picks English for English-language Telegram clients', async () => {
      const auth = await login({ id: 1002, first_name: 'Ann', language_code: 'en-GB' });
      expect(auth.me.user.language).toBe('en');
    });

    it('loads the same account on later logins and refreshes Telegram details', async () => {
      const first = await login({ id: 1003, first_name: 'Old', username: 'old_name' });
      const second = await login({ id: 1003, first_name: 'New', username: 'new_name' });

      expect(second.isNewUser).toBe(false);
      expect(second.me.user.id).toBe(first.me.user.id);
      expect(second.me.user).toMatchObject({ firstName: 'New', telegramUsername: 'new_name' });
      expect(await prisma.user.count()).toBe(1);
    });

    it('never creates duplicate accounts under concurrent first logins', async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, () =>
          http()
            .post('/api/v1/auth/telegram')
            .send({ initData: initDataFor({ id: 1004, first_name: 'Racer' }) }),
        ),
      );

      expect(results.map((r) => r.status)).toEqual(Array(8).fill(200));
      const ids = new Set(results.map((r) => authEnvelope.parse(r.body).data.me.user.id));
      expect(ids.size).toBe(1);
      expect(await prisma.user.count()).toBe(1);
      expect(await prisma.playerProfile.count()).toBe(1);
      expect(results.filter((r) => authEnvelope.parse(r.body).data.isNewUser)).toHaveLength(1);
    });

    it('rejects replayed init data', async () => {
      const initData = initDataFor({ id: 1005, first_name: 'Replay' });
      await http().post('/api/v1/auth/telegram').send({ initData }).expect(200);

      const res = await http().post('/api/v1/auth/telegram').send({ initData }).expect(401);
      expect(errorEnvelopeSchema.parse(res.body).error.details).toEqual({
        reason: 'INIT_DATA_REPLAYED',
      });
    });

    it('rejects tampered and expired init data', async () => {
      const tampered = initDataFor({ id: 1006, first_name: 'Eve' }).replace('1006', '1007');
      const bad = await http()
        .post('/api/v1/auth/telegram')
        .send({ initData: tampered })
        .expect(401);
      expect(errorEnvelopeSchema.parse(bad.body).error.details).toEqual({
        reason: 'INIT_DATA_INVALID',
      });

      const stale = initDataFor(
        { id: 1006, first_name: 'Eve' },
        Math.floor(Date.now() / 1000) - 7200,
      );
      const old = await http().post('/api/v1/auth/telegram').send({ initData: stale }).expect(401);
      expect(errorEnvelopeSchema.parse(old.body).error.details).toEqual({
        reason: 'INIT_DATA_EXPIRED',
      });
      expect(await prisma.user.count()).toBe(0);
    });

    it('validates the request body', async () => {
      const res = await http().post('/api/v1/auth/telegram').send({ telegramId: 42 }).expect(400);
      expect(errorEnvelopeSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
    });

    it('refuses banned accounts', async () => {
      const auth = await login({ id: 1008, first_name: 'Banned' });
      await prisma.user.update({ where: { id: auth.me.user.id }, data: { status: 'BANNED' } });

      const res = await http()
        .post('/api/v1/auth/telegram')
        .send({ initData: initDataFor({ id: 1008, first_name: 'Banned' }) })
        .expect(403);
      expect(errorEnvelopeSchema.parse(res.body).error.details).toEqual({
        reason: 'ACCOUNT_BANNED',
      });
      // Existing sessions stop working too.
      await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${auth.tokens.accessToken}`)
        .expect(403);
    });

    it('rate-limits login attempts per client', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 31; i += 1) {
        const res = await http().post('/api/v1/auth/telegram').send({ initData: 'hash=bad' });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 30).every((s) => s === 401)).toBe(true);
      expect(statuses[30]).toBe(429);
    });
  });

  describe('access tokens, refresh and logout', () => {
    it('requires a valid access token for /me', async () => {
      const missing = await http().get('/api/v1/me').expect(401);
      expect(errorEnvelopeSchema.parse(missing.body).error.details).toEqual({
        reason: 'TOKEN_MISSING',
      });

      const invalid = await http()
        .get('/api/v1/me')
        .set('authorization', 'Bearer not.a.jwt')
        .expect(401);
      expect(errorEnvelopeSchema.parse(invalid.body).error.details).toEqual({
        reason: 'TOKEN_INVALID',
      });

      const auth = await login({ id: 2001, first_name: 'Me' });
      const res = await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${auth.tokens.accessToken}`)
        .expect(200);
      expect(meEnvelope.parse(res.body).data.user.id).toBe(auth.me.user.id);
    });

    it('rotates refresh tokens and revokes the session when an old one is reused', async () => {
      const auth = await login({ id: 2002, first_name: 'Rotor' });

      const rotated = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: auth.tokens.refreshToken })
        .expect(200);
      const next = authEnvelope.parse(rotated.body).data.tokens;
      expect(next.refreshToken).not.toBe(auth.tokens.refreshToken);
      await http().get('/api/v1/me').set('authorization', `Bearer ${next.accessToken}`).expect(200);

      const reused = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: auth.tokens.refreshToken })
        .expect(401);
      expect(errorEnvelopeSchema.parse(reused.body).error.details).toEqual({
        reason: 'REFRESH_TOKEN_REUSED',
      });

      // The whole session is gone: the newest refresh token and access token die with it.
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: next.refreshToken })
        .expect(401);
      const denied = await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${next.accessToken}`)
        .expect(401);
      expect(errorEnvelopeSchema.parse(denied.body).error.details).toEqual({
        reason: 'SESSION_REVOKED',
      });
      expect(
        await prisma.auditLog.count({ where: { action: 'auth.refresh_reuse_detected' } }),
      ).toBe(1);
    });

    it('ends only the current session on logout', async () => {
      const phone = await login({ id: 2003, first_name: 'Two' });
      const desktop = await login({ id: 2003, first_name: 'Two' });

      await http()
        .post('/api/v1/auth/logout')
        .set('authorization', `Bearer ${phone.tokens.accessToken}`)
        .expect(200);

      await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${phone.tokens.accessToken}`)
        .expect(401);
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: phone.tokens.refreshToken })
        .expect(401);
      await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${desktop.tokens.accessToken}`)
        .expect(200);
    });

    it('rejects malformed refresh tokens without touching sessions', async () => {
      const res = await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'garbage' })
        .expect(401);
      expect(errorEnvelopeSchema.parse(res.body).error.details).toEqual({
        reason: 'TOKEN_INVALID',
      });
    });
  });

  describe('PATCH /me/profile', () => {
    const patch = (token: string, body: object, key?: string) => {
      const req = http().patch('/api/v1/me/profile').set('authorization', `Bearer ${token}`);
      if (key) req.set('idempotency-key', key);
      return req.send(body);
    };

    it('requires an Idempotency-Key', async () => {
      const auth = await login({ id: 3001, first_name: 'Key' });
      const res = await patch(auth.tokens.accessToken, { displayName: 'Keymaster' }).expect(400);
      expect(errorEnvelopeSchema.parse(res.body).error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    });

    it('sets the chosen display name, normalized, and audits it', async () => {
      const auth = await login({ id: 3002, first_name: 'Kamol' });
      const res = await patch(
        auth.tokens.accessToken,
        { displayName: '  Kamol   Builder ' },
        'name-key-0001',
      ).expect(200);

      expect(meEnvelope.parse(res.body).data.profile.displayName).toBe('Kamol Builder');
      const me = await http()
        .get('/api/v1/me')
        .set('authorization', `Bearer ${auth.tokens.accessToken}`)
        .expect(200);
      expect(meEnvelope.parse(me.body).data.profile.displayName).toBe('Kamol Builder');
      expect(await prisma.auditLog.count({ where: { action: 'profile.display_name_set' } })).toBe(
        1,
      );
    });

    it('replays the stored response for a retried key and rejects a reused key with a new body', async () => {
      const auth = await login({ id: 3003, first_name: 'Retry' });
      const first = await patch(
        auth.tokens.accessToken,
        { displayName: 'Retrier' },
        'retry-key-0001',
      ).expect(200);
      const again = await patch(
        auth.tokens.accessToken,
        { displayName: 'Retrier' },
        'retry-key-0001',
      ).expect(200);

      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(meEnvelope.parse(again.body).data).toEqual(meEnvelope.parse(first.body).data);
      expect(await prisma.auditLog.count({ where: { action: 'profile.display_name_set' } })).toBe(
        1,
      );

      const conflict = await patch(
        auth.tokens.accessToken,
        { displayName: 'Other' },
        'retry-key-0001',
      ).expect(409);
      expect(errorEnvelopeSchema.parse(conflict.body).error.code).toBe('IDEMPOTENCY_CONFLICT');
    });

    it('keeps display names unique regardless of case', async () => {
      const a = await login({ id: 3004, first_name: 'A' });
      const b = await login({ id: 3005, first_name: 'B' });
      await patch(a.tokens.accessToken, { displayName: 'Dawnbringer' }, 'unique-key-a01').expect(
        200,
      );

      const res = await patch(
        b.tokens.accessToken,
        { displayName: 'DAWNBRINGER' },
        'unique-key-b01',
      ).expect(409);
      expect(errorEnvelopeSchema.parse(res.body).error.code).toBe('DISPLAY_NAME_TAKEN');
      // A failed attempt releases its key, so the player can retry it with another name.
      await patch(b.tokens.accessToken, { displayName: 'Duskbringer' }, 'unique-key-b01').expect(
        200,
      );
    });

    it('lets exactly one of two players claim the same name concurrently', async () => {
      const a = await login({ id: 3006, first_name: 'A' });
      const b = await login({ id: 3007, first_name: 'B' });
      const [ra, rb] = await Promise.all([
        patch(a.tokens.accessToken, { displayName: 'Contested' }, 'race-key-a0001'),
        patch(b.tokens.accessToken, { displayName: 'contested' }, 'race-key-b0001'),
      ]);
      expect([ra.status, rb.status].sort()).toEqual([200, 409]);
    });

    it('rejects invalid names with the problem code', async () => {
      const auth = await login({ id: 3008, first_name: 'X' });
      const res = await patch(
        auth.tokens.accessToken,
        { displayName: 'NOVA' },
        'invalid-key-01',
      ).expect(400);
      expect(errorEnvelopeSchema.parse(res.body).error.details).toEqual({
        issues: [{ path: 'displayName', message: 'RESERVED' }],
      });
    });

    it('changes the language', async () => {
      const auth = await login({ id: 3009, first_name: 'Lang', language_code: 'uz' });
      const res = await patch(auth.tokens.accessToken, { language: 'en' }, 'lang-key-0001').expect(
        200,
      );
      expect(meEnvelope.parse(res.body).data.user.language).toBe('en');
    });
  });
});
