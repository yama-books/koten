import { beforeEach } from 'vitest';

// Vitest aliases window to globalThis. Read Storage from the actual jsdom window
// so Node's file-backed localStorage getter cannot shadow it.
const { jsdom } = globalThis as typeof globalThis & { jsdom: { window: Window } };
const storage = jsdom.window.localStorage;

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  enumerable: true,
  writable: true,
  value: storage,
});

beforeEach(() => storage.clear());
