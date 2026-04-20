/**
 * Vitest setup — runs once before every test file.
 *
 * Intentionally minimal: no jest-dom matchers, no global mocks. Per-
 * test files mock what they need with `vi.mock`. happy-dom provides
 * the DOM globals (`document`, `window`) that React Testing Library
 * needs to render.
 */

import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Unmount + clear the DOM between tests so renders don't leak.
afterEach(() => {
  cleanup();
});
