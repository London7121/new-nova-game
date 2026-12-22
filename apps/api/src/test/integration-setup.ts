import { execFileSync } from 'node:child_process';

/** Development data must never be touched: tests run on `<database>_test`. */
export function testDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) parsed.pathname = `/${name}_test`;
  return parsed.toString();
}

export function testRedisUrl(url: string): string {
  const parsed = new URL(url);
  parsed.pathname = '/15';
  return parsed.toString();
}

export default function setup(): void {
  const databaseUrl = process.env['DATABASE_URL'];
  const redisUrl = process.env['REDIS_URL'];
  if (!databaseUrl || !redisUrl) {
    throw new Error('Integration tests need DATABASE_URL and REDIS_URL (see .env.example)');
  }
  process.env['DATABASE_URL'] = testDatabaseUrl(databaseUrl);
  process.env['REDIS_URL'] = testRedisUrl(redisUrl);
  process.env['NODE_ENV'] = 'test';

  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: process.env,
  });
}
