import { defineConfig, configDefaults } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ['**/*.spec.ts', '**/*.spec.tsx'],
    exclude: [...configDefaults.exclude, '**/playwright/**'],
    environment: 'node',
  },
});
