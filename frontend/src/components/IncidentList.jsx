import { memo } from "react";
import HereLink from "./ui/HereLink";
import OutLink from "./ui/OutLink";
import { formatSpanOfDays, sliceRange } from "../lib/history";
import { commitUrl, evidenceFor, incidentList, proseParts } from "../lib/incidents";
import { incidentAnchor } from "../lib/siteSearch";

/**
 * Everything that has broken, newest first: what happened, what changed because
 * of it, and the commit. The numbers are the ones on the year chart and on the
 * pipeline. Days without data that nobody has an explanation for are on the
 * list too, and say so.
 *
 * Under each title is what it did to the data. That is read off the data where
 * there is a sentence for it, so it can never contradict the chart.
 *
 * On a wide screen the two columns are named once, at the top, like a table's.
 *
 * @param {Array<object>} days   /history days, or none while they load
 * @param {string} [range]       how much of them the chart is showing
 */
const Prose = ({ text }) =>
  proseParts(text).map((part, i) =>
    part.code ? (
      <code key={i} className="mono text-fg min-[380px]:whitespace-nowrap">
        {part.text}
      </code>
    ) : (
      part.text
    )
  );

const ROW =
  "grid grid-cols-[2rem_minmax(0,1fr)] md:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-[clamp(0px,3.4vw,48px)] nav:grid-cols-[1.5rem_minmax(0,16.5rem)_minmax(0,1fr)_minmax(0,1fr)]";
const LABEL = "text-sm text-fg-subtle nav:sr-only";

const Entry = ({ entry: i, days, range }) => {
  const visible = sliceRange(days ?? [], range);
  // A day the chart does not reach back to widens it.
  const outside = visible.length > 0 && i.from < visible[0].day;
  const outcome = (i.kind === "incident" && evidenceFor(i, days)) || i.outcome;
  return (
    <li id={incidentAnchor(i)} tabIndex={-1} className={`${ROW} gap-y-4 border-t border-line py-7`}>
      <span className="text-2xl font-medium tabular-nums text-honey">{i.number}</span>
      <div className="md:col-span-2 nav:col-span-1">
        <h3 className="text-[22px] font-medium leading-[1.22] tracking-[-0.02em]">{i.title}</h3>
        <p className="mt-1.5 text-sm text-fg-muted">
          <HereLink
            set={{ day: i.from, ...(outside && { days: null }) }}
            hash="year"
            aria-label={`${formatSpanOfDays(i.from, i.to)}, on the chart`}
            className="inline-block py-1 tabular-nums"
          >
            {formatSpanOfDays(i.from, i.to)}
          </HereLink>
          {outcome && <span className="block max-w-[34em]">{outcome}</span>}
        </p>
      </div>
      <div className="col-start-2 nav:col-start-auto">
        {i.changed && <h4 className={LABEL}>What happened</h4>}
        <p className="text-fg-muted max-md:text-sm">
          <Prose text={i.happened} />
        </p>
      </div>
      {i.changed && (
        <div className="col-start-2 md:col-start-auto">
          <h4 className={LABEL}>What changed</h4>
          <p className="max-md:text-sm">
            <Prose text={i.changed} />{" "}
            <OutLink href={commitUrl(i.commit)} aria-label={`Commit ${i.commit} on GitHub`} className="mono inline-block">
              {i.commit}
            </OutLink>
          </p>
        </div>
      )}
    </li>
  );
};

const IncidentList = ({ days, range = "all" }) => (
  <div id="incidents">
    <div aria-hidden="true" className={`${ROW} pb-2.5 text-sm text-fg-subtle max-nav:hidden`}>
      <span className="col-start-3">What happened</span>
      <span>What changed</span>
    </div>
    <ol>
      {incidentList(days).map((i) => (
        <Entry key={i.id} entry={i} days={days} range={range} />
      ))}
    </ol>
  </div>
);

export default memo(IncidentList);
