import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'cli', include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 120_000, hookTimeout: 60_000, env: { BLOOBY_NO_REPORTS: '1' } } });
