import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

if (typeof window !== 'undefined') {
  // Runs a cleanup after each test case (e.g. clearing jsdom)
  afterEach(() => {
    cleanup();
  });

  // Mock ResizeObserver which is not available in jsdom
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any;

  // Mock scrollIntoView
  window.HTMLElement.prototype.scrollIntoView = function() {};
}