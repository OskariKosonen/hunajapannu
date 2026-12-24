import { lazy } from "react";

/**
 * Views as separate downloads.
 *
 * With every view in one file the page had grown to 148 kB of JavaScript, most
 * of it for screens a visitor may never open.
 */
const loaders = [];

export function lazyView(load) {
  loaders.push(load);
  return lazy(load);
}

/** Fetches the rest once the page has settled, so opening a view is instant. */
export function prefetchViews() {
  // Not for someone who has asked their browser to save data.
  if (navigator.connection?.saveData) return undefined;
  const run = () => loaders.forEach((load) => load().catch(() => {}));
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 2000);
  return () => clearTimeout(id);
}
