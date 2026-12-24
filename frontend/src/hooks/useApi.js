import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Builds a query string, dropping empties so the URL stays readable and the
 * cache key on the server stays stable. "all" is the sentinel the filter
 * chips use for "no filter".
 */
export function buildUrl(base, params = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== "" && v != null && v !== "all") qs.set(k, v);
  }
  const q = qs.toString();
  return q ? `${base}?${q}` : base;
}

/** The list endpoints answer { rows, total, ... }; the simple ones a bare array. */
const asRows = (data) => (Array.isArray(data) ? data : data?.rows ?? []);
const asTotal = (data) => (Array.isArray(data) ? data.length : Number(data?.total ?? 0));

/**
 * The last answer to every request, for the life of the page.
 *
 * Going Back used to show a page of skeletons first, which is too short to
 * scroll to where the reader was. Now a page that was open a moment ago comes
 * back whole, and its requests go out anyway and replace what has changed.
 */
const KEEP_FOR_MS = 10 * 60_000;
const KEEP = 60;
const answers = new Map();
const remember = (url, data) => {
  answers.delete(url);
  answers.set(url, { data, at: Date.now() });
  if (answers.size > KEEP) answers.delete(answers.keys().next().value);
};
const recall = (url) => {
  const hit = url ? answers.get(url) : null;
  return hit && Date.now() - hit.at < KEEP_FOR_MS ? hit.data : null;
};
export const clearApiCache = () => {
  answers.clear();
  underway.clear();
};

/**
 * Requests on their way, so that two parts of a page asking for the same thing
 * at the same time share one. The last one to lose interest aborts it.
 */
const underway = new Map();
function request(url) {
  let entry = underway.get(url);
  if (!entry) {
    const controller = new AbortController();
    entry = { users: 0, controller };
    entry.answer = (async () => {
      const res = await fetch(url, { signal: controller.signal });
      const status = res.status ?? 0;
      return res.ok ? { ok: true, status, data: await res.json() } : { ok: false, status };
    })().finally(() => {
      if (underway.get(url) === entry) underway.delete(url);
    });
    underway.set(url, entry);
  }
  entry.users += 1;
  let left = false;
  return {
    answer: entry.answer,
    leave() {
      if (left) return;
      left = true;
      entry.users -= 1;
      if (entry.users > 0) return;
      if (underway.get(url) === entry) underway.delete(url);
      entry.controller.abort();
    },
  };
}

/**
 * The dashboard-wide refresh tick (see useRefresh.js). Declared here rather
 * than imported, because useRefresh.js imports useVisibleInterval from this
 * file. Outside a provider the tick never moves, so isolated tests and
 * one-off fetches behave exactly as before.
 */
export const RefreshTickContext = createContext(0);

/**
 * One API-backed panel: data, totals, loading and error, with the previous
 * request given up whenever a new one starts.
 *
 * Fast typing in a search box would otherwise leave responses racing, and the
 * slowest — not the newest — could land last. Every call gives up its
 * predecessor, and a request given up is not an error to report.
 *
 * @param {string} url        Request URL; refetches whenever it changes.
 * @param {object} [options]
 * @param {boolean} [options.enabled=true]  Skip fetching while false.
 * @param {function} [options.onData]       Extra handling for the raw payload.
 */
export function useApi(url, { enabled = true, onData } = {}) {
  const [known] = useState(() => (enabled ? recall(url) : null));
  const [rows, setRows] = useState(() => asRows(known));
  const [total, setTotal] = useState(() => asTotal(known));
  const [raw, setRaw] = useState(known);
  // Loading from the first render when a request is about to start. It used
  // to start false, so the first frame showed the empty state ("No data yet")
  // for a moment before the skeleton, and the page jumped twice.
  const [loading, setLoading] = useState(() => Boolean(enabled && url));
  const [error, setError] = useState("");
  // The HTTP status of the last answer, for the callers to whom a 404 is a
  // result and not a failure.
  const [status, setStatus] = useState(0);

  const requestRef = useRef(null);
  // The request the data on show is the answer to.
  const answeredRef = useRef(known ? url : null);
  // Kept in a ref so a caller passing an inline arrow does not retrigger the
  // effect on every render.
  const onDataRef = useRef(onData);
  useEffect(() => {
    onDataRef.current = onData;
  }, [onData]);

  const run = useCallback(async () => {
    if (!enabled || !url) return;

    requestRef.current?.leave();
    const mine = request(url);
    requestRef.current = mine;
    const current = () => requestRef.current === mine;

    setLoading(true);
    setError("");
    try {
      const { ok, status: code, data } = await mine.answer;
      if (!current()) return;
      setStatus(code);
      if (!ok) throw new Error(`API error ${code}`);
      remember(url, data);
      answeredRef.current = url;
      setRaw(data);
      setRows(asRows(data));
      setTotal(asTotal(data));
      onDataRef.current?.(data);
    } catch (err) {
      if (err.name === "AbortError" || !current()) return; // replaced on purpose
      console.error(err);
      setError(err.message || "Failed to fetch");
      // A refresh that fails leaves the last figures up. A search that fails
      // must not: they are the answer to another question.
      if (answeredRef.current !== url) {
        setRaw(null);
        setRows([]);
        setTotal(0);
      }
    } finally {
      if (current()) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [url, enabled]);

  // Re-run on the shared refresh tick as well as on a new URL.
  const tick = useContext(RefreshTickContext);
  useEffect(() => {
    run();
  }, [run, tick]);

  // Nobody is waiting any more when the panel goes away.
  useEffect(
    () => () => {
      requestRef.current?.leave();
      requestRef.current = null;
    },
    []
  );

  return { rows, total, raw, loading, error, status, refetch: run };
}

/** Delays a rapidly-changing value (a search box) so it can drive requests. */
export function useDebounced(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/**
 * Breakpoint state via matchMedia, which fires only when the breakpoint is
 * actually crossed — tracking window.innerWidth in state re-rendered the whole
 * tree continuously while a window was being dragged.
 */
export function useMediaQuery(query) {
  // useSyncExternalStore rather than state synced by an effect: matchMedia is
  // an external store, and subscribing to it directly avoids the extra render
  // that mirroring it into state causes.
  const subscribe = useCallback(
    (onStoreChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onStoreChange);
      return () => mql.removeEventListener("change", onStoreChange);
    },
    [query]
  );

  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/**
 * Refreshes on an interval, but only while the tab is visible, and refreshes
 * once immediately on return. Background tabs previously polled every endpoint
 * every two minutes indefinitely.
 */
export function useVisibleInterval(callback, intervalMs) {
  const savedRef = useRef(callback);
  // Assigned in an effect, not during render: the interval always calls the
  // latest callback without the interval itself being torn down and rebuilt.
  useEffect(() => {
    savedRef.current = callback;
  }, [callback]);

  useEffect(() => {
    let timer = null;
    const tick = () => {
      if (!document.hidden) savedRef.current();
    };
    const start = () => {
      clearInterval(timer);
      timer = setInterval(tick, intervalMs);
    };

    start();
    const onVisibility = () => {
      if (document.hidden) {
        clearInterval(timer);
      } else {
        savedRef.current();
        start();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
}
