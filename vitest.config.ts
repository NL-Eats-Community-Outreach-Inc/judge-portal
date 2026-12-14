import { defineConfig } from 'vitest/config';
import { loadEnvConfig } from '@next/env';
import path from 'path';

loadEnvConfig(process.cwd());

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.spec.ts'],
    globals: false,
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.ts', 'app/api/**/route.ts'],
      exclude: ['lib/db/schema.ts', 'lib/types.ts', 'lib/theme.ts', 'lib/hooks/**', 'lib/api/**'],
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      'server-only': path.resolve(__dirname, 'tests/unit/test-utils/empty.ts'),
    },
  },
});