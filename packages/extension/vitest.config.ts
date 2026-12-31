import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { configDefaults, defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [WxtVitest()],
        test: {
          name: 'unit',
          include: ['**/*.spec.ts', '**/*.spec.tsx'],
          exclude: [...configDefaults.exclude, '**/*.component.spec.{ts,tsx}', '**/playwright/**'],
          environment: 'node',
        },
      },
      {
        plugins: [react(), tailwindcss(), babel({ presets: [reactCompilerPreset()] })],
        optimizeDeps: {
          entries: ['**/*.component.spec.{ts,tsx}'],
          include: ['@monaco-editor/react', '@radix-ui/react-tabs'],
        },
        resolve: {
          alias: {
            '@': import.meta.dirname,
            '~': import.meta.dirname,
          },
        },
        test: {
          name: 'browser',
          include: ['**/*.component.spec.ts', '**/*.component.spec.tsx'],
          exclude: [...configDefaults.exclude, '**/playwright/**'],
          setupFiles: ['./vitest.browser.setup.ts'],
          browser: {
            enabled: true,
            provider: playwright({
              launchOptions: {
                channel: 'chromium',
              },
            }),
            headless: true,
            screenshotFailures: false,
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
