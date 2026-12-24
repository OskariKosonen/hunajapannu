import { useEffect, useState } from "react";
import PageLink from "../ui/PageLink";
import { LogoMark, SearchIcon } from "../ui/icons";
import QuestionsMenu from "./QuestionsMenu";
import { cx } from "../../lib/cx";
import { NAV_PAGES } from "../../lib/pages";
import { useNow } from "../../hooks/useRefresh";
import { formatRelative, formatTimestamp } from "../../lib/format";

// The sensor sees several events a minute. Ten quiet minutes means something
// upstream has stopped, which is exactly the failure that once went unnoticed
// for four days while every service reported healthy.
const STALE_AFTER_MS = 10 * 60 * 1000;

/**
 * How fresh the data is, as a sentence beside a small dot. The age changes all
 * the time and nobody wants it read out, so a screen reader hears only that
 * something stopped, once, when it does.
 */
const Freshness = ({ lastEventAt, apiDown }) => {
  const now = useNow(5000);
  const t = lastEventAt ? new Date(lastEventAt).getTime() : NaN;
  const known = Number.isFinite(t);
  const stale = known && now - t > STALE_AFTER_MS;
  const age = known ? formatRelative(lastEventAt, now) : "";
  const trouble = apiDown ? "API unreachable" : stale ? `No events for ${age.replace(" ago", "")}` : "";

  return (
    <>
      <span
        title={known ? `Newest event at ${formatTimestamp(lastEventAt)}` : undefined}
        aria-hidden="true"
        className={cx(
          "hidden items-center gap-2.5 whitespace-nowrap text-sm tabular-nums wide:flex",
          trouble ? "text-warn" : "text-fg-subtle"
        )}
      >
        <span className={cx("h-2 w-2 rounded-full", trouble ? "bg-warn" : known ? "bg-accent" : "bg-fg-subtle")} />
        {trouble || (known ? `Last event ${age}` : "Connecting")}
      </span>
      <span role="status" className="sr-only">
        {apiDown ? "API unreachable" : stale ? "No new events are arriving" : ""}
      </span>
    </>
  );
};

/**
 * The bar at the top: the pot, the five questions, how fresh the data is, and
 * search. Below 1080 px the questions move behind one button that says so.
 *
 * @param {object} page   The page on screen, from lib/pages.js.
 */
const SiteHeader = ({ page, lastEventAt, apiDown, onSearch }) => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const current = page.under ?? page.id;

  return (
    <header className={cx("sticky top-0 z-40 border-b bg-canvas", scrolled ? "border-line" : "border-transparent")}>
      <div className="wrap flex h-[60px] items-center gap-2 nav:h-[72px] nav:gap-10">
        <PageLink to="overview" plain aria-label="hunajapannu.fi, front page" className="flex min-h-11 items-center gap-2.5">
          <LogoMark size={32} className="max-[350px]:h-7 max-[350px]:w-7" />
          <span className="text-[16px] font-medium tracking-[-0.02em] min-[351px]:text-[18px]">hunajapannu.fi</span>
        </PageLink>

        <nav aria-label="Questions" className="hidden h-full nav:block">
          <ul className="flex h-full gap-[1.8rem] text-sm">
            {NAV_PAGES.map((p) => {
              const active = p.id === current;
              return (
                <li key={p.id} className="h-full">
                  <PageLink
                    to={p.id}
                    plain
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "relative flex h-full items-center whitespace-nowrap hover:text-fg",
                      active
                        ? "text-fg after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:bg-honey after:content-['']"
                        : "text-fg-muted"
                    )}
                  >
                    {p.label}
                  </PageLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center nav:gap-6">
          <Freshness lastEventAt={lastEventAt} apiDown={apiDown} />
          <button
            type="button"
            onClick={onSearch}
            aria-haspopup="dialog"
            aria-label="Search the site"
            className="flex min-h-11 min-w-11 items-center justify-center gap-2.5 text-sm text-fg-muted hover:text-fg"
          >
            <SearchIcon size={18} />
            <span className="hidden nav:inline">
              Search <kbd className="pl-1 font-sans text-fg-subtle">/</kbd>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            className="min-h-11 pl-2 text-base text-fg min-[351px]:pl-3 nav:hidden"
          >
            Questions
          </button>
        </div>
      </div>
      {menuOpen && <QuestionsMenu current={current} onClose={() => setMenuOpen(false)} />}
    </header>
  );
};

export default SiteHeader;
