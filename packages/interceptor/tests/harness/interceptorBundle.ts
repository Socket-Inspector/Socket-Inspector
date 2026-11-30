import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { installHarnessConsumer } from './consumerScript';

/**
 * Bundles the package recursively from the `src/index.ts` entry point
 * into an output string containing JS code. When executed in the browser,
 * this JS sets window.__interceptor to an object containing the exports
 * from `src/index.ts`.
 */
export async function bundleInterceptor(): Promise<string> {
  const interceptorEntryPoint = fileURLToPath(new URL('../../src/index.ts', import.meta.url));
  const bundle = await rolldown({ input: interceptorEntryPoint });
  try {
    const { output } = await bundle.generate({ format: 'iife', name: '__interceptor' });
    return output[0].code;
  } finally {
    await bundle.close();
  }
}

/**
 * Runs at document start, before any page script: the interceptor bundle, then the
 * harness consumer (see `installHarnessConsumer`), which patches the page's `WebSocket`.
 */
export function createPatchScript(interceptorBundle: string): string {
  // Playwright runs init scripts inside a function, so the bundle's `var __interceptor`
  // is local to this script rather than a global.
  return `${interceptorBundle}\n(${installHarnessConsumer.toString()})(__interceptor);\n`;
}
