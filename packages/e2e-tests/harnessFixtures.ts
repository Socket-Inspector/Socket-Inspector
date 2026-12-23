import { test as base } from '@playwright/test';
import { harnessFixture, type Harness } from './harness/harnessFixture';

export const test = base.extend<{
  harness: Harness;
}>({
  harness: harnessFixture,
});

export const expect = test.expect;
