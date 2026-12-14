import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@lyraflow/lyrics-core': r('./packages/lyrics-core/src/index.ts'),
      '@lyraflow/renderer': r('./packages/renderer/src/index.ts'),
      '@lyraflow/theme-kit': r('./packages/theme-kit/src/index.ts'),
      '@lyraflow/subsonic-client': r('./packages/subsonic-client/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'apps/desktop/src/**/*.test.ts'],
    // Windows 沙箱下 forks 池会被拒绝（spawn EPERM），统一用线程池
    pool: 'threads',
  },
});
