import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    setupFiles: './setupTests.ts',
    css: true,
    testTimeout: 10000, // 10 seconds timeout for integration tests
    coverage: {
      exclude: [
        'scripts/**',
        'components/BankAccountSettingsModal.tsx',
        'components/EventDetail/index.ts',
        '**/*.test.{ts,tsx}',
        'setupTests.ts',
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'utils/*.test.ts',
            'services/{statsEngine,gamificationEngine}.test.ts',
            'api/**/*.test.ts',
            'tests/api/**/*.test.ts',
            'scripts/*.test.ts',
          ],
          exclude: ['utils/imageCompression.test.ts', '**/node_modules/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: [
            '**/*.test.tsx',
            'hooks/*.test.ts',
            'components/**/*.test.ts',
            'services/{storage,useStatistics}.test.ts',
            'utils/imageCompression.test.ts',
          ],
          exclude: ['**/node_modules/**'],
        },
      },
    ],
  },
});