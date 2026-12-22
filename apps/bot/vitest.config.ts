import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['@afterworld/source'] },
  ssr: { resolve: { conditions: ['@afterworld/source'] } },
  test: { include: ['src/**/*.test.ts'] },
});
