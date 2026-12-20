import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      // Server modules import 'server-only'; under Vitest that marker would throw.
      'server-only': path.resolve(import.meta.dirname, 'node_modules/server-only/empty.js'),
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', hookTimeout: 60_000, testTimeout: 20_000 },
});
