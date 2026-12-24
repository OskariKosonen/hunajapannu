import { memo, useMemo, useState } from "react";
import Panel from "./ui/Panel";
import SegmentedControl from "./ui/SegmentedControl";
import { EmptyState, ErrorNotice } from "./ui/states";
import HistoryChart from "./HistoryChart";
import { useMediaQuery } from "../hooks/useApi";
import { formatNumber } from "../lib/format";
import { METRICS, RANGES, countOf, formatDay, formatFullDay, incidentOn, runsOf, sliceRange } from "../lib/history";

/**
 * The daily chart with its controls and, above it, everything known about one
 * day. The readout always shows a day: the one under the pointer, else the
 * selected one, else the last finished one.
 */

const Figure = ({ value, unit }) => (
  <span className="whitespace-nowrap">
    <span className="tabular-nums text-fg">{formatNumber(value)}</span> {value === 1 ? unit[0] : unit[1]}
  </span>
);

const Readout = ({ day, today, metric, incident }) => {
  const others = [
    ...METRICS.filter((m) => m.value !== metric.value),
    { value: "sessions", unit: ["session", "sessions"] },
  ];
  return (
    // Room for the longest version, so moving along the chart never moves it:
    // the figures wrap on a phone, and an incident adds a line.
    <div className="min-h-[8.5rem] min-[360px]:min-h-[7.25rem] sm:min-h-[6rem]">
      <div className="text-sm text-fg-muted">
        {formatFullDay(day.day)}
        {day.day === today && ", so far"}
      </div>
      {day.state === "counted" ? (
        <>
          <div className="text-2xl font-semibold tracking-tight tabular-nums text-fg">
            {countOf(day[metric.value], metric.unit)}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-fg-muted">
            {others.map((m) => (
              <Figure key={m.value} value={day[m.value]} unit={m.unit} />
            ))}
          </div>
        </>
      ) : (
        <div className="text-2xl font-semibold tracking-tight text-fg-muted">
          {day.state === "empty" ? "No events stored" : "Not counted yet"}
        </div>
      )}
      {incident && (
        <p className="mt-0.5 truncate text-sm text-warn">
          Incident {incident.number}: {incident.title}
        </p>
      )}
    </div>
  );
};

const KEY_TEXT = "inline-flex items-center gap-1.5 whitespace-nowrap";

/** What the shading means, naming only what is in view. */
const Key = ({ days, today, hasIncidents }) => (
  <div className="mt-3 flex min-h-4 flex-wrap gap-x-5 gap-y-1 text-xs text-fg-subtle">
    {hasIncidents && (
      <span className={KEY_TEXT}>
        <span className="h-3 w-3 rounded-sm bg-warn/20" aria-hidden="true" /> Incident, numbered as in the list
      </span>
    )}
    {runsOf(days, "empty").length > 0 && (
      <span className={KEY_TEXT}>
        <svg width="12" height="12" aria-hidden="true" className="rounded-sm">
          <rect width="12" height="12" fill="rgb(var(--surface-2))" />
          <path d="M-2 8 8 -2M1 13 13 1M7 15 15 7" stroke="rgb(var(--line-strong))" strokeWidth="2.5" />
        </svg>{" "}
        No events stored
      </span>
    )}
    {runsOf(days, "pending").length > 0 && (
      <span className={KEY_TEXT}>
        <span className="h-3 w-3 rounded-sm border border-line bg-surface-2" aria-hidden="true" /> Not counted yet, filled
        in automatically
      </span>
    )}
    {days[days.length - 1]?.day === today && (
      <span className={KEY_TEXT}>
        <svg width="16" height="12" aria-hidden="true">
          <path d="M0 6h16" stroke="rgb(var(--accent))" strokeWidth="1.5" strokeDasharray="3 3" />
        </svg>{" "}
        Today so far
      </span>
    )}
  </div>
);

const HistoryPanel = ({
  history,
  loading,
  error,
  incidents,
  range,
  onRange,
  metricId,
  onMetric,
  selected,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(null);
  const wide = useMediaQuery("(min-width: 640px)");
  const height = wide ? 300 : 240;

  const all = history?.days;
  const today = history?.to ?? null;
  const days = useMemo(() => sliceRange(all ?? [], range), [all, range]);
  const metric = METRICS.find((m) => m.value === metricId) ?? METRICS[0];

  const find = (day) => (day ? days.find((d) => d.day === day) : undefined);
  const lastFinished = days.length > 1 ? days[days.length - 2] : days[0];
  const chosen = find(selected) ?? lastFinished;
  const shown = find(hovered) ?? chosen;
  const inView = incidents.some((i) => days.length > 0 && i.to >= days[0].day && i.from <= days[days.length - 1].day);

  return (
    <Panel
      title={metric.title}
      description={
        <>
          Every day since the honeypot went online{all?.length ? ` on ${formatDay(history.from)}` : ""}. Days are in UTC.
        </>
      }
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <SegmentedControl
            label="Figure"
            options={METRICS}
            value={metric.value}
            onChange={onMetric}
            className="max-w-full flex-wrap"
          />
          <SegmentedControl
            label="Range"
            options={RANGES}
            value={RANGES.some((r) => r.value === range) ? range : "all"}
            onChange={onRange}
          />
        </div>
      }
    >
      {!shown ? (
        error ? (
          <ErrorNotice>Failed to load the history: {error}</ErrorNotice>
        ) : loading ? (
          <div aria-busy="true" aria-label="Loading">
            <div className="min-h-[8.5rem] space-y-2.5 pt-1 min-[360px]:min-h-[7.25rem] sm:min-h-[6rem]">
              <div className="h-4 w-48 animate-pulse rounded bg-surface-3" />
              <div className="h-7 w-40 animate-pulse rounded bg-surface-3" />
              <div className="h-4 w-64 max-w-full animate-pulse rounded bg-surface-3" />
            </div>
            <div className="animate-pulse rounded bg-surface-2" style={{ height }} />
            <div className="mt-3 h-4" />
          </div>
        ) : (
          <EmptyState title="No history yet." hint="It starts with the first recorded event." />
        )
      ) : (
        <>
          <Readout day={shown} today={today} metric={metric} incident={incidentOn(incidents, shown.day)} />
          <HistoryChart
            days={days}
            metric={metric}
            today={today}
            incidents={incidents}
            selected={chosen.day}
            onSelect={onSelect}
            onHover={setHovered}
            height={height}
          />
          <Key days={days} today={today} hasIncidents={inView} />
        </>
      )}
    </Panel>
  );
};

export default memo(HistoryPanel);
