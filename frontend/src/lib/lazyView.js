import { lazy } from "react";

/**
 * Views as separate downloads.
 *
 * With every view in one file the page had grown to 148 kB of JavaScript, most
 * of it for screens a visitor may never open.
 */
const loaders = [];

const RELOADED_KEY = "hunajapannu:reloaded-at";

/**
 * A page that will not load is usually one that no longer exists: file names
 * change with every deploy, and a tab opened before it asks for the old ones.
 * The address already names the page that was asked for, so loading the site
 * again opens it. Once a minute at most, or a file that is really missing
 * would reload the page forever.
 */
export function reloadOnce(error, { now = Date.now(), reload = () => window.location.reload() } = {}) {
  if (navigator.onLine === false) throw error;
  try {
    if (now - Number(window.sessionStorage.getItem(RELOADED_KEY)) < 60_000) throw error;
    window.sessionStorage.setItem(RELOADED_KEY, String(now));
  } catch {
    throw error;
  }
  reload();
  return new Promise(() => {}); // Nothing more to show here.
}

/** A part of a page as a download of its own, fetched when it is needed. */
export const lazyPart = (load) => lazy(() => load().catch(reloadOnce));

/** A page. Like a part, and also fetched ahead by prefetchViews(). */
export function lazyView(load) {
  loaders.push(load);
  return lazyPart(load);
}

/** Whether an error means that a file did not arrive, in each browser's words. */
export const isLoadError = (error) =>
  /dynamically imported module|importing a module script failed|not a valid javascript mime type/i.test(error?.message ?? "");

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
