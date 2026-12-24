import { useCallback, useEffect, useState } from "react";

/**
 * Changes several query parameters as one step in the history.
 *
 * For jumps that cross components: opening a profile from inside a session
 * swaps two parameters, and a search from the command palette lands in a view
 * that may already be mounted with its own copy of the state. The popstate
 * event is what every useUrlState already listens to for Back, so they all
 * re-read the address bar.
 *
 * @param {object} changes  Parameter -> value; null or "" removes it.
 */
export function goTo(changes) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === "") params.delete(key);
    else params.set(key, value);
  }
  const qs = params.toString();
  const next = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  if (next === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
  window.history.pushState(null, "", next);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/**
 * Keeps a piece of UI state in the query string.
 *
 * Without this nothing on the dashboard is linkable: you cannot send someone
 * a specific attacker session or a filtered view, and a refresh silently drops
 * every search box. Uses replaceState so typing in a search field does not
 * stack up history entries, and listens for popstate so Back still works.
 *
 * @param {string} key      Query-string parameter name.
 * @param {string} fallback Value used when the parameter is absent.
 * @param {object} [options]
 * @param {boolean} [options.push=false] Add a history entry instead of
 *   replacing the current one. For navigation (switching views) Back should
 *   undo the change; for a search box it should not undo every keystroke.
 */
export function useUrlState(key, fallback = "", { push = false } = {}) {
  const read = useCallback(() => {
    if (typeof window === "undefined") return fallback;
    return new URLSearchParams(window.location.search).get(key) ?? fallback;
  }, [key, fallback]);

  const [value, setValue] = useState(read);

  // Back/forward should move the UI, not just the address bar.
  useEffect(() => {
    const onPop = () => setValue(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [read]);

  const update = useCallback(
    (next) => {
      setValue(next);
      const params = new URLSearchParams(window.location.search);
      if (next === fallback || next === "" || next == null) {
        params.delete(key);
      } else {
        params.set(key, next);
      }
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (push && nextUrl !== current) {
        window.history.pushState(null, "", nextUrl);
      } else {
        window.history.replaceState(null, "", nextUrl);
      }
    },
    [key, fallback, push]
  );

  return [value, update];
}
