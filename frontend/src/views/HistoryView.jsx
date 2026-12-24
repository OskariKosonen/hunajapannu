import { memo, useCallback, useMemo } from "react";
import HistoryPanel from "../components/HistoryPanel";
import IncidentsPanel from "../components/IncidentsPanel";
import WeekdayPanel from "../components/WeekdayPanel";
import { Tile } from "../components/KpiStrip";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi } from "../hooks/useApi";
import { useUrlState } from "../hooks/useUrlState";
import { API } from "../lib/api";
import { formatNumber } from "../lib/format";
import { formatDay, formatSpanOfDays, sliceRange } from "../lib/history";
import { INCIDENTS } from "../lib/incidents";

const NUMBERED = INCIDENTS.map((incident, i) => ({ ...incident, number: i + 1 }));

const NO_DAYS = [];

const HistoryView = () => {
  const { raw, loading, error } = useApi(API.HISTORY);
  const [range, setRange] = useUrlState("days", "all");
  const [metric, setMetric] = useUrlState("figure", "events");
  const [day, setDay] = useUrlState("day");

  const days = raw?.days ?? NO_DAYS;
  const s = raw?.summary;
  const gap = s?.longestGap;
  const waiting = loading && !raw;

  // Incidents outside the series (a fresh database, say) have nothing to mark.
  const incidents = useMemo(
    () => (raw ? NUMBERED.filter((i) => days.some((d) => d.day >= i.from && d.day <= i.to)) : NUMBERED),
    [raw, days]
  );

  const showIncident = useCallback(
    (incident) => {
      const visible = sliceRange(days, range);
      if (visible.length > 0 && incident.from < visible[0].day) setRange("all");
      setDay(incident.from);
    },
    [days, range, setRange, setDay]
  );

  return (
    <div className="space-y-4">
      <section
        aria-label="Summary of the whole period"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4"
      >
        <Tile
          label="A typical day"
          loading={waiting}
          value={formatNumber(s?.medianDay)}
          hint={s?.daysWithData ? `events, median of ${formatNumber(s.daysWithData)} days` : "events"}
        />
        <Tile
          label="Busiest day"
          loading={waiting}
          value={formatNumber(s?.busiestDay?.events)}
          hint={s?.busiestDay ? `events on ${formatDay(s.busiestDay.day)}` : "events"}
        />
        <Tile
          label="Days with data"
          loading={waiting}
          value={formatNumber(s?.daysWithData)}
          hint={
            s
              ? `of ${formatNumber(s.days)}${s.daysPending ? `, ${formatNumber(s.daysPending)} still to count` : ""}`
              : ""
          }
        />
        <Tile
          label="Longest gap"
          loading={waiting}
          value={gap ? `${gap.days} ${gap.days === 1 ? "day" : "days"}` : s && !s.daysPending ? "None" : "—"}
          hint={gap ? formatSpanOfDays(gap.from, gap.to) : s && !s.daysPending ? "no day without events" : ""}
        />
      </section>

      <ErrorBoundary name="Daily history">
        <HistoryPanel
          history={raw}
          loading={loading}
          error={error}
          incidents={incidents}
          range={range}
          onRange={setRange}
          metricId={metric}
          onMetric={setMetric}
          selected={day}
          onSelect={setDay}
        />
      </ErrorBoundary>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        {incidents.length > 0 && (
          <ErrorBoundary name="Incidents">
            <IncidentsPanel incidents={incidents} days={days} onShow={showIncident} />
          </ErrorBoundary>
        )}
        <ErrorBoundary name="By weekday">
          <WeekdayPanel history={raw} loading={loading} error={error} />
        </ErrorBoundary>
      </div>
    </div>
  );
};

export default memo(HistoryView);
