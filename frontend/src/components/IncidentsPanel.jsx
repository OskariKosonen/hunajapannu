import { memo } from "react";
import Panel from "./ui/Panel";
import { coverage, describeDays, formatSpanOfDays } from "../lib/history";

/** What the series itself holds for those days, which decides what is said. */
const Evidence = ({ incident, days }) => {
  // Holds the space until the series is here, so the list does not grow.
  if (days.length === 0) {
    return (
      <span className="invisible" aria-hidden="true">
        {incident.ifMissing ?? incident.ifComplete}
      </span>
    );
  }
  const { state, missing } = coverage(incident, days);
  if (state === "unknown") return null;
  if (state === "missing") {
    return (
      <>
        {incident.ifMissing} No events are stored for {describeDays(missing)}.
      </>
    );
  }
  return <>{incident.ifComplete}</>;
};

/** The numbers on the chart, spelled out. Each one selects its first day. */
const IncidentsPanel = ({ incidents, days, onShow }) => (
  <Panel title="Incidents" description="What went wrong on the numbered days, and what changed afterwards.">
    <ol className="space-y-4">
      {incidents.map((i) => (
        <li key={i.id} className="flex gap-3">
          <span
            className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-warn/60 bg-surface-2 text-2xs font-semibold text-warn"
            aria-hidden="true"
          >
            {i.number}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="text-sm font-medium text-fg">{i.title}</h3>
              <button
                type="button"
                onClick={() => onShow(i)}
                aria-label={`Show ${formatSpanOfDays(i.from, i.to)} on the chart`}
                className="text-xs tabular-nums text-accent hover:underline underline-offset-2"
              >
                {formatSpanOfDays(i.from, i.to)}
              </button>
            </div>
            <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">
              {i.text} <Evidence incident={i} days={days} />
            </p>
          </div>
        </li>
      ))}
    </ol>
  </Panel>
);

export default memo(IncidentsPanel);
