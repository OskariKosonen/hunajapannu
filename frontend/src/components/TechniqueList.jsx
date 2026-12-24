import { memo } from "react";
import PageLink from "./ui/PageLink";
import { techniqueInfo } from "../lib/techniqueNames";
import { formatNumber } from "../lib/format";
import { cx } from "../lib/cx";

/**
 * The techniques, each with what it means in a sentence and how many commands
 * show it. Pressing one filters the table of commands and goes there; pressing
 * the chosen one takes the filter off.
 *
 * @param {Array<{ id: string }>} techniques  The catalogue from /mitre.
 * @param {object} counts                     Commands per technique, from /commands.
 */
const TechniqueList = ({ techniques, counts, active }) => (
  <ul aria-label="Techniques" className="mt-8 grid gap-x-[clamp(40px,5vw,80px)] md:grid-cols-2">
    {techniques
      .map((t) => ({ ...techniqueInfo(t.id, t), count: Number(counts?.[t.id]) || 0 }))
      .sort((a, b) => b.count - a.count)
      .map(({ id, name, explanation, count }) => {
        const lit = id === active;
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-5">
              <span>
                <span className={cx("font-medium", count > 0 && "underline decoration-data decoration-[1.5px] underline-offset-[0.22em] group-hover:decoration-honey")}>
                  {name}
                </span>{" "}
                <span className="whitespace-nowrap text-2xs text-fg-subtle">{id}</span>
              </span>
              <span className="shrink-0 tabular-nums text-fg-muted">{formatNumber(count)}</span>
            </span>
            <span className="mt-1 block max-w-[34em] text-sm text-fg-muted">{explanation}</span>
          </>
        );
        return (
          <li key={id} className="border-t border-line">
            {count > 0 ? (
              <PageLink
                to="inside"
                params={{ tag: lit ? null : id }}
                hash={lit ? "techniques" : "commands"}
                plain
                aria-current={lit ? "true" : undefined}
                className={cx("group block py-3 transition-colors hover:text-honey md:py-3.5", lit && "text-honey")}
              >
                {body}
              </PageLink>
            ) : (
              <span className="block py-3 text-fg-muted md:py-3.5">{body}</span>
            )}
          </li>
        );
      })}
  </ul>
);

export default memo(TechniqueList);
