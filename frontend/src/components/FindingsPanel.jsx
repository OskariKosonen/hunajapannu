import { memo } from "react";
import { ChevronRightIcon } from "./ui/icons";

/**
 * What the numbers above add up to, for someone who has never read a security
 * dashboard: one sentence each, and a way into the view it came from.
 *
 * Four slots hold their height while loading so the panels below do not move.
 */
const CELL = "bg-surface px-4 py-4 sm:px-5 min-h-[6.75rem] sm:min-h-[8.5rem]";

const FindingsPanel = ({ findings, loading, onNavigate }) => {
  if (!loading && findings.length === 0) return null;

  return (
    <section aria-labelledby="findings-title" className="overflow-hidden rounded-lg border border-line bg-surface">
      <h2 id="findings-title" className="px-4 pt-3.5 pb-3 text-base font-semibold text-fg sm:px-5">
        What stands out
      </h2>
      <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        {loading && findings.length === 0
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className={CELL} aria-hidden="true">
                <div className="h-6 w-32 rounded bg-surface-3 animate-pulse" />
                <div className="mt-2 h-4 w-full rounded bg-surface-3 animate-pulse" />
              </li>
            ))
          : findings.map((f) => (
              <li key={f.id} className={`${CELL} flex flex-col`}>
                <p className="text-sm leading-relaxed text-fg-muted">
                  {f.parts.map((p, i) =>
                    p.strong ? (
                      <strong key={i} className="block text-lg font-semibold text-fg tabular-nums">
                        {p.strong}
                      </strong>
                    ) : (
                      // The figure sits on its own line, so the sentence does
                      // not need the space or comma that would follow it.
                      <span key={i}>{p.replace(/^[,\s]+/, "")}</span>
                    )
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate(f.view)}
                  className="mt-auto -ml-1 inline-flex items-center gap-1 self-start rounded px-1 pt-2 text-sm text-fg-subtle hover:text-fg transition-colors"
                >
                  {f.link}
                  <ChevronRightIcon size={13} />
                </button>
              </li>
            ))}
      </ul>
    </section>
  );
};

export default memo(FindingsPanel);
