import react from '@vitejs/plugin-react';
import { defaultClientConditions, loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const ENV_DIR = '../..';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  envDir: ENV_DIR,
  // Consume workspace packages from source: no package build needed for dev or tests.
  resolve: { conditions: ['@afterworld/source', ...defaultClientConditions] },
  // Vitest runs modules through the SSR pipeline: read workspace sources there too.
  ssr: { resolve: { conditions: ['@afterworld/source'] } },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    // Same origin as in production (nginx): one HTTPS tunnel serves app and API.
    proxy: {
      '/api': { target: `http://localhost:${loadEnv(mode, ENV_DIR, '')['API_PORT'] ?? '3000'}` },
    },
    // Telegram needs HTTPS, so local testing goes through a tunnel.
    allowedHosts: [
      '.trycloudflare.com',
      '.ngrok-free.app',
      '.pinggy.link',
      '.pinggy-free.link',
      '.pinggy.net',
    ],
  },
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
}));
