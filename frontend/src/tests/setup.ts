
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Clean up rendered components after each test.
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

// Mock browser media queries for responsive components.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
  }),
});

// Mock ResizeObserver for responsive layouts.
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal("ResizeObserver", MockResizeObserver);

// Mock IntersectionObserver for animated components.
class MockIntersectionObserver {
  readonly root = null;
  readonly rootMargin = "0px";
  readonly thresholds = [0];

  observe() {}
  unobserve() {}
  disconnect() {}

  takeRecords() {
    return [];
  }
}

vi.stubGlobal(
  "IntersectionObserver",
  MockIntersectionObserver
);

// Mock browser scrolling APIs.
Object.defineProperty(window, "scrollTo", {
  writable: true,
  configurable: true,
  value: () => {},
});

Object.defineProperty(
  HTMLElement.prototype,
  "scrollIntoView",
  {
    writable: true,
    configurable: true,
    value: () => {},
  }
);
