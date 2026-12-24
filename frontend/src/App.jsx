import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import CommandPalette from "./components/CommandPalette";
import PickProvider from "./components/PickProvider";
import FollowBar from "./components/layout/FollowBar";
import NextQuestion from "./components/layout/NextQuestion";
import SiteFooter from "./components/layout/SiteFooter";
import SiteHeader from "./components/layout/SiteHeader";
import ErrorBoundary from "./components/common/ErrorBoundary";
import HomePage from "./views/HomePage";
import NotFoundPage from "./views/NotFoundPage";
import { lazyView, prefetchViews } from "./lib/lazyView";
import { API, PAGE_SIZE, REFRESH_INTERVAL_MS } from "./lib/api";
import { PAGES, attackerParams, pageById } from "./lib/pages";
import { goTo } from "./lib/nav";
import { useApi, buildUrl, RefreshTickContext } from "./hooks/useApi";
import { ApiStatusContext } from "./hooks/useApiStatus";
import { CatalogueContext } from "./hooks/useCatalogue";
import { PageFocusContext } from "./hooks/usePageFocus";
import { usePaletteKeys } from "./hooks/usePaletteKeys";
import { RefreshContext, useRefreshClock } from "./hooks/useRefresh";
import { useRoute } from "./hooks/useRoute";
import { TitleContext } from "./hooks/useTitle";

/**
 * The shell: header, the page the address asks for, footer.
 *
 * Each page owns its own data. Only the one on screen is mounted, so only its
 * endpoints are fetched. The front page comes with the shell, since that is
 * what most visitors land on; the others arrive when opened, or a moment
 * earlier, once the browser is idle.
 *
 * Pages and their old names are listed in lib/pages.js.
 */
const VIEWS = {
  overview: HomePage,
  who: lazyView(() => import("./views/WhoPage")),
  guess: lazyView(() => import("./views/GuessPage")),
  inside: lazyView(() => import("./views/InsidePage")),
  left: lazyView(() => import("./views/LeftPage")),
  running: lazyView(() => import("./views/RunningPage")),
  try: lazyView(() => import("./views/TryPage")),
};
const AttackerPage = lazyView(() => import("./views/AttackerPage"));

// An attacker's page belongs under this question.
const WHO = pageById("who");

// The browser tab. A tab shows ~20 characters, so a title says what is on
// screen and nothing else: the favicon already says which site it is.
const SITE = "Hunajapannu.fi";

function Shell() {
  const route = useRoute();
  const { page, ip, session, lost, key } = route;
  const attacker = !lost && Boolean(ip || session);
  const { paletteOpen, openPalette, closePalette } = usePaletteKeys();

  // Newest event, for the header's live or stale line, and the shell's own
  // canary: if this fails and has never succeeded, the API is down rather than
  // one endpoint misbehaving.
  // The front page shows the newest event as well, so there both read it from
  // the one request: two gave two ages for the same thing.
  const pulseApi = useApi(buildUrl(API.LATEST_EVENTS, { limit: page.id === "overview" && !attacker ? PAGE_SIZE.EVENTS : 1 }));
  const lastEventAt = pulseApi.rows[0]?.timestamp ?? null;
  const apiDown = Boolean(pulseApi.error) && pulseApi.rows.length === 0;

  // The technique catalogue, read by everything that names one.
  const mitreApi = useApi(API.MITRE);
  const catalogue = useMemo(
    () => ({
      techniques: mitreApi.rows,
      byId: Object.fromEntries(mitreApi.rows.map((t) => [t.id, t])),
    }),
    [mitreApi.rows]
  );

  const [titleDetail, setTitleDetail] = useState("");
  const pageTitle = lost ? "Page not found" : titleDetail || (attacker ? ip.slice(0, 40) || "Visit" : page.id === "overview" ? SITE : page.label);
  useEffect(() => {
    document.title = pageTitle;
  }, [pageTitle]);

  // Raised when the page is replaced, and taken by the new page's heading.
  // In a layout effect: the heading looks for it in an ordinary one, after.
  const focusPendingRef = useRef(false);
  const shownKey = useRef(key);
  useLayoutEffect(() => {
    if (shownKey.current !== key) focusPendingRef.current = true;
    shownKey.current = key;
  }, [key]);

  useEffect(prefetchViews, []);

  // An address has a page to itself, wherever it was typed.
  const jump = useCallback((params, anchor) => goTo(params.ip ? attackerParams(params) : params, anchor), []);
  const openSession = useCallback((id) => goTo(attackerParams({ session: id })), []);
  const View = lost ? NotFoundPage : attacker ? AttackerPage : VIEWS[page.id];

  return (
    <CatalogueContext.Provider value={catalogue}>
      <TitleContext.Provider value={setTitleDetail}>
        <ApiStatusContext.Provider value={apiDown}>
          <PageFocusContext.Provider value={focusPendingRef}>
            <div className="flex min-h-screen flex-col">
              {/* Hidden until focused; the first thing Tab lands on. */}
              <a
                href="#content"
                onClick={(e) => {
                  // Not the browser's jump: that would put #content in the
                  // address, where the parts of a page have their names.
                  e.preventDefault();
                  document.getElementById("content")?.focus();
                }}
                className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-md focus:bg-fg focus:px-4 focus:py-2.5 focus:text-canvas"
              >
                Skip to content
              </a>

              <SiteHeader page={attacker ? WHO : page} lastEventAt={lastEventAt} apiDown={apiDown} onSearch={openPalette} />

              {/* The container that .bleed measures itself against. */}
              <main id="content" tabIndex={-1} className="flex-1 [container-type:inline-size] focus:outline-none">
                <div className="wrap">
                  {apiDown && (
                    <p role="status" className="mt-4 border-l-[3px] border-warn pl-4 text-base text-fg-muted">
                      <span className="font-medium text-warn">The API is not responding at the moment.</span> The honeypot
                      keeps recording in the meantime, and this page fills in again as soon as the API is back.
                    </p>
                  )}
                  <ErrorBoundary key={key} name={attacker ? "This attacker" : page.label}>
                    {/* Tall enough that the footer does not flash up while a page loads, also
                        when the page then opens at a part of it a little way down. */}
                    <Suspense fallback={<div className="min-h-[200vh]" aria-busy="true" />}>
                      <View ip={ip} session={session} onOpenSession={openSession} />
                      {/* The front page has just answered all of them. */}
                      {!lost && (attacker || page.id !== "overview") ? <NextQuestion page={attacker ? WHO : page} /> : <div className="h-20" />}
                    </Suspense>
                  </ErrorBoundary>
                </div>
              </main>

              {/* Outside <main>: a footer is a sibling landmark, not page content.
                  A new one with every page: kept, it would be the one thing on
                  screen that jumps when a short page gives way to a long one. */}
              <SiteFooter key={key} />
              <FollowBar page={page} />
            </div>
            {paletteOpen && <CommandPalette views={PAGES} onGo={jump} onClose={closePalette} />}
          </PageFocusContext.Provider>
        </ApiStatusContext.Provider>
      </TitleContext.Provider>
    </CatalogueContext.Provider>
  );
}

function App() {
  // One clock for every panel: each useApi refetches when the tick moves.
  const clock = useRefreshClock(REFRESH_INTERVAL_MS);
  return (
    <RefreshContext.Provider value={clock}>
      <RefreshTickContext.Provider value={clock.tick}>
        <PickProvider>
          <Shell />
        </PickProvider>
      </RefreshTickContext.Provider>
    </RefreshContext.Provider>
  );
}

export default App;
