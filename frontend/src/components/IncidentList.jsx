import { memo } from "react";
import OutLink from "./ui/OutLink";
import { formatSpanOfDays } from "../lib/history";
import { commitUrl, evidenceFor, incidentList, proseParts } from "../lib/incidents";
import { incidentAnchor } from "../lib/siteSearch";

/**
 * Everything that has broken, newest first: what happened on one side, what
 * changed because of it on the other, with the commit. The numbers are the
 * ones on the year chart. Days without data that nobody has an explanation for
 * are on the list too, and say so.
 *
 * @param {Array<object>} days       /history days, or none while they load
 * @param {function} [onShow]        (incident) => void: show it on the chart
 */
const Prose = ({ text }) =>
  proseParts(text).map((part, i) =>
    part.code ? (
      <code key={i} className="mono text-fg">
        {part.text}
      </code>
    ) : (
      part.text
    )
  );

const IncidentList = ({ days, onShow }) => (
  <ol id="incidents">
    {incidentList(days).map((i) => (
      <li
        key={i.id}
        id={incidentAnchor(i)}
        className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 border-t border-line py-8 md:grid-cols-[3.2rem_minmax(0,1fr)]"
      >
        <span className="text-2xl font-medium tabular-nums text-honey">{i.number}</span>
        <div>
          <h3 className="text-2xl font-medium tracking-[-0.022em]">{i.title}</h3>
          <p className="mt-1 text-sm text-fg-muted">
            {onShow ? (
              <button
                type="button"
                onClick={() => onShow(i)}
                aria-label={`Show ${formatSpanOfDays(i.from, i.to)} on the chart`}
                className="link min-h-8 tabular-nums"
              >
                {formatSpanOfDays(i.from, i.to)}
              </button>
            ) : (
              <span className="tabular-nums">{formatSpanOfDays(i.from, i.to)}</span>
            )}
            {i.outcome && `. ${i.outcome}.`}
          </p>
          <div className="mt-4 grid gap-x-12 gap-y-4 md:grid-cols-2">
            <div>
              {i.changed && <h4 className="text-sm text-fg-subtle">What happened</h4>}
              <p className="text-fg-muted">
                <Prose text={i.happened} /> {i.kind === "incident" && evidenceFor(i, days)}
              </p>
            </div>
            {i.changed && (
              <div>
                <h4 className="text-sm text-fg-subtle">What changed</h4>
                <p>
                  <Prose text={i.changed} />{" "}
                  <OutLink href={commitUrl(i.commit)} aria-label={`Commit ${i.commit} on GitHub`} className="mono">
                    {i.commit}
                  </OutLink>
                </p>
              </div>
            )}
          </div>
        </div>
      </li>
    ))}
  </ol>
);

export default memo(IncidentList);
