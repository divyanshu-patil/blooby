import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'native', globalSetup: './test/setup.ts', testTimeout: 60_000, include: ['test/**/*.test.ts'], environment: 'node' } });
