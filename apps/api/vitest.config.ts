import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // NestJS dependency injection needs decorator metadata, which esbuild cannot emit.
  plugins: [
    swc.vite({
      jsc: {
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
        target: 'es2023',
      },
      module: { type: 'es6' },
    }),
  ],
  resolve: { conditions: ['@afterworld/source'] },
  ssr: { resolve: { conditions: ['@afterworld/source'] } },
  test: {
    include: ['src/**/*.test.ts'],
    // Integration tests need PostgreSQL and Redis: `pnpm test:integration`.
    exclude: ['src/**/*.int.test.ts', '**/node_modules/**'],
  },
});
