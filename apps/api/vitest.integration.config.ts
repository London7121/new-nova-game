import { defineConfig } from 'vitest/config';

import base from './vitest.config.js';

// Real PostgreSQL and Redis. The global setup points DATABASE_URL at the
// `<name>_test` database, applies migrations, and uses Redis database 15.
// Built by hand rather than with mergeConfig, which would concatenate the
// unit config's include/exclude lists.
export default defineConfig({
  plugins: base.plugins,
  resolve: base.resolve,
  ssr: base.ssr,
  test: {
    include: ['src/**/*.int.test.ts'],
    globalSetup: ['./src/test/integration-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
