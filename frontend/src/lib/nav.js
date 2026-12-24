/**
 * Moving around the site: the address bar, the history, and where on the page
 * the reader was.
 *
 * Every change of address goes through here, because three things have to stay
 * in step. An entry in the history has a key, so its scroll position can be
 * found again. The browser's own scroll restoration is off: it runs before a
 * view has rendered, when the page is still too short to scroll. And a link
 * somebody clicked is told apart from Back, since one starts at the top and
 * the other returns to where it left.
 */

const SCROLL_KEY = "hunajapannu:scroll";

let counter = 0;
const newKey = () => `${Date.now().toString(36)}-${counter++}`;

const positions = new Map();
let currentKey = null;
// How the page came to be showing what it shows: "load", "push" or "pop".
let lastMove = "load";

const url = (params, hash) => {
  const qs = params.toString();
  // Everything is at the root. From a mistyped path too, or it would come along.
  return `/${qs ? `?${qs}` : ""}${hash ? `#${hash}` : ""}`;
};
const here = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
const hashNow = () => window.location.hash.slice(1);

/** The present query with some parameters changed; null or "" removes one. */
function paramsWith(changes) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value == null || value === "") params.delete(key);
    else params.set(key, value);
  }
  return params;
}

/** The address these changes lead to, for an href that works in a new tab. */
export const hrefFor = (changes, hash = "") => url(paramsWith(changes), hash);

/** Changes the address without a new entry in the history. */
export function replaceParams(changes, hash = hashNow()) {
  window.history.replaceState(window.history.state, "", url(paramsWith(changes), hash));
}

const announce = () => window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));

/** Same, and says so to everything that reads the address. */
export function replaceAndTell(changes, hash) {
  replaceParams(changes, hash);
  lastMove = "replace";
  announce();
}

/**
 * Goes somewhere: one step in the history, however many parameters change.
 *
 * The popstate event is what every useUrlState already listens to for Back, so
 * all of them re-read the address bar.
 *
 * @param {object} changes  Parameter -> value; null or "" removes it.
 * @param {string} [hash]   The part of the page to land on.
 */
export function goTo(changes, hash = "") {
  const next = url(paramsWith(changes), hash);
  if (next === here()) {
    // Already there, but perhaps scrolled away from it.
    lastMove = "push";
    announce();
    return;
  }
  positions.set(currentKey, window.scrollY);
  currentKey = newKey();
  window.history.pushState({ key: currentKey, from: true }, "", next);
  lastMove = "push";
  announce();
}

/** The previous entry if this site made it, else the given address. */
export function goBack(fallback) {
  if (window.history.state?.from) window.history.back();
  else goTo(fallback);
}

/** What the reader had done to a page that the address does not say. */
export const readEntryState = (name) => window.history.state?.ui?.[name];
export function writeEntryState(name, value) {
  const state = window.history.state ?? {};
  window.history.replaceState({ ...state, ui: { ...state.ui, [name]: value } }, "", here());
}

export const movedBy = () => lastMove;
export const savedPosition = () => positions.get(currentKey);

/**
 * Starts keeping track. Called once by the shell, before its first render has
 * anything to scroll to. Returns a function that stops.
 */
export function trackEntries() {
  if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  try {
    for (const [k, y] of JSON.parse(window.sessionStorage.getItem(SCROLL_KEY) ?? "[]")) positions.set(k, y);
  } catch {
    /* private mode: Back within this page load still works */
  }
  const claim = () => {
    currentKey = window.history.state?.key ?? null;
    if (currentKey) return true;
    currentKey = newKey();
    window.history.replaceState({ ...window.history.state, key: currentKey }, "", here());
    return false;
  };
  claim();

  const onPop = (e) => {
    // Our own announcement. The browser's events are trusted, ours are not.
    if (!e.isTrusted) return;
    // The address has changed but the page has not: this is still where the
    // reader was in the entry they are leaving.
    positions.set(currentKey, window.scrollY);
    // An entry without a key is one the browser made: somebody has typed
    // another part of the page into the address bar.
    lastMove = claim() ? "pop" : "push";
  };
  const onHide = () => {
    positions.set(currentKey, window.scrollY);
    try {
      window.sessionStorage.setItem(SCROLL_KEY, JSON.stringify([...positions].slice(-50)));
    } catch {
      /* as above */
    }
  };
  // Capture: before any component re-reads the address.
  window.addEventListener("popstate", onPop, true);
  window.addEventListener("pagehide", onHide);
  return () => {
    window.removeEventListener("popstate", onPop, true);
    window.removeEventListener("pagehide", onHide);
  };
}

/**
 * Scrolls to a place that may not exist yet, and holds it while the page fills
 * in above it. Stops when the page has been still for a moment, or as soon as
 * the reader takes over.
 *
 * @param {() => number|null} targetY  Where to be, or null while unknown.
 */
export function scrollWhenReady(targetY, { patience = 4000, still = 400 } = {}) {
  const started = performance.now();
  let lastChange = started;
  let last = null;
  let missing = false;
  let frame = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) window.removeEventListener(type, stop);
  };
  const step = () => {
    const now = performance.now();
    const y = targetY();
    if (y == null) missing = true;
    // It has just appeared, along with everything around it. Scrolling in the
    // same frame would count, and look, as if the footer had jumped.
    if (y != null && missing) {
      missing = false;
      last = y;
      lastChange = now;
      frame = requestAnimationFrame(step);
      return;
    }
    const reachable = document.documentElement.scrollHeight - window.innerHeight;
    if (y !== last || (y != null && reachable < y)) lastChange = now;
    last = y;
    if (y != null) {
      const to = Math.max(0, Math.min(y, reachable));
      if (Math.abs(window.scrollY - to) > 1) window.scrollTo({ top: to, behavior: "instant" });
    }
    if (now - started > patience || (y != null && now - lastChange > still)) stop();
    else frame = requestAnimationFrame(step);
  };
  // A moment later: the Enter that chose this place is still on its way up to
  // the window, and is not the reader taking over.
  setTimeout(() => {
    if (stopped) return;
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) window.addEventListener(type, stop, { passive: true });
  });
  step();
  return stop;
}

/** A row's `open` for DataTable, from the parameters it leads to. */
export const opening = (changes, { hash = "", label } = {}) => ({ changes, hash, label, go: () => goTo(changes, hash) });
