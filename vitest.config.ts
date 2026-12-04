import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: { url: 'http://localhost/' },
    },
    setupFiles: ['./tests/screen/setup-storage.ts'],
    include: ['tests/screen/**/*.test.tsx'],
    passWithNoTests: false,
  },
});
