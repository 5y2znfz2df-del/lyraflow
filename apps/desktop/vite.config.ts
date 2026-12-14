import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@lyraflow/lyrics-core': r('../../packages/lyrics-core/src/index.ts'),
      '@lyraflow/renderer': r('../../packages/renderer/src/index.ts'),
      '@lyraflow/theme-kit': r('../../packages/theme-kit/src/index.ts'),
      '@lyraflow/subsonic-client': r('../../packages/subsonic-client/src/index.ts'),
    },
  },
  server: {
    port: 5273,
    strictPort: true,
    host: '127.0.0.1',
  },
  build: {
    target: 'esnext',
    sourcemap: true,
  },
  clearScreen: false,
});
