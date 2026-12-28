import { defineConfig } from 'vitest/config';

// The change of the clocks only exists where the app is used, not on a server in UTC
process.env.TZ = 'Europe/Berlin';

export default defineConfig({
  test: {
    // tests/ui belongs to Playwright (npm run test:ui). ONLY: just the files with one of these words,
    // so that mutation tests of one part do not wait for all others
    include: process.env.ONLY?.split(',').map((w) => `src/**/*${w}*.test.ts`) ?? ['src/**/*.test.ts'],
    testTimeout: 20_000,
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/db/**/*.ts'],
      exclude: ['**/__tests__/**'],
      reporter: ['text', 'html'],
      reportsDirectory: 'reports/coverage',
    },
  },
});
