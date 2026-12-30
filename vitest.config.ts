import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['app/tests/**/*.test.ts'], environment: 'node' },
  resolve: { alias: { '@': join(import.meta.dirname, 'app') } },
});
