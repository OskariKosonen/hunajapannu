import { useEffect } from "react";
import PageLink from "../ui/PageLink";
import { usePick } from "../../hooks/usePick";
import { isModalOpen } from "../../hooks/useModal";
import { pageById } from "../../lib/pages";
import { cx } from "../../lib/cx";

/**
 * What the reader is following, what this page knows about it, and where else
 * it turns up. Fixed to the bottom, so picking something moves nothing.
 */
const FollowBar = ({ page }) => {
  const { pick, facts, clear } = usePick();

  useEffect(() => {
    if (!pick) return undefined;
    const onKeyDown = (e) => {
      // A dialog closes first; Escape in a field is the field's own.
      if (e.key !== "Escape" || e.defaultPrevented || isModalOpen()) return;
      if (e.target.closest?.("input, textarea, select")) return;
      clear();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pick, clear]);

  const all = Object.values(facts);
  const label = all.find((f) => f.label)?.label ?? pick?.label;
  const text = all.map((f) => f.text).filter(Boolean).join(" ");
  const elsewhere = pick?.places.filter((p) => p.view !== page.id) ?? [];

  return (
    <>
      {/* Room for the bar under the footer. Like the footer it is a new one on
          every page: kept, it would jump when a long page gives way to a short one. */}
      {pick && <div key={page.id} className="h-28 sm:h-16" aria-hidden="true" />}
      {/* Always there, so that a screen reader hears it fill. */}
      <div role="status">
        {pick && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-honey bg-surface-2">
            <div className="wrap flex min-h-16 flex-wrap items-center gap-x-7 gap-y-0.5 py-2 text-sm">
              <span className="min-w-0 truncate text-lg font-medium text-honey">
                Following <span className={cx(pick.mono && "mono")}>{label}</span>
              </span>
              {text && <span className="w-full tabular-nums text-fg-muted sm:w-auto">{text}</span>}
              <span className="ml-auto flex flex-wrap items-center gap-x-6">
                {elsewhere.map((p) => (
                  <PageLink key={p.view} to={p.view} hash={p.anchor} plain className="link inline-flex min-h-11 items-center">
                    {pageById(p.view).label}
                  </PageLink>
                ))}
                <button type="button" onClick={clear} className="min-h-11 text-fg-muted hover:text-fg">
                  Stop following
                </button>
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default FollowBar;
