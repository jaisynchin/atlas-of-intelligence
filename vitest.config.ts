import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['shared', 'worker', 'frontend'],
    coverage: {
      provider: 'v8',
      include: [
        'shared/src/**/*.ts',
        'worker/src/**/*.ts',
        'frontend/src/lib/**/*.ts',
        'frontend/src/hooks/**/*.ts',
        'frontend/src/components/**/*.tsx',
      ],
      exclude: ['worker/src/index.ts', '**/*.d.ts', 'frontend/src/components/globe/**'],
      reporter: ['text-summary', 'text'],
    },
  },
});
