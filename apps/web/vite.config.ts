import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  envDir: '../..',
  // Consume workspace packages from source: no package build needed for dev or tests.
  resolve: { conditions: ['@afterworld/source', ...defaultClientConditions] },
  server: { host: true, port: 5173, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks stay cached across app deploys.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'zod', test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
});
