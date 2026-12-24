import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { clearApiCache } from "../hooks/useApi";

afterEach(() => {
  cleanup();
  clearApiCache();
});

// jsdom has the function and only complains that it does nothing.
window.scrollTo = vi.fn();

// jsdom has no matchMedia; useMediaQuery subscribes to it.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  });
}
