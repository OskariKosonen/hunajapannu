import { memo, useMemo, useState } from "react";
import YearChart from "./figures/YearChart";
import HereLink from "./ui/HereLink";
import Parts from "./ui/Parts";
import Readout from "./ui/Readout";
import SegmentedControl from "./ui/SegmentedControl";
import { EmptyState, ErrorNotice } from "./ui/states";
import { useMediaQuery } from "../hooks/useApi";
import { useMeasuredWidth } from "../hooks/useMeasuredWidth";
import { useUrlState } from "../hooks/useUrlState";
import { historyHeading } from "../lib/answers";
import { formatNumber } from "../lib/format";
import {
  METRICS, RANGES, countOf, daysPerBar, formatFullDay, formatSpanOfDays, incidentOn, sliceRange, weekdayPattern, weekdaySentence,
} from "../lib/history";
import { INCIDENTS, unexplainedGaps } from "../lib/incidents";
import { incidentAnchor } from "../lib/siteSearch";

/**
 * Every day since the honeypot went online, to be read and not only looked at:
 * which figure, how far back, and everything known about one day. The numbers
 * over the bars lead to what broke, further down the page.
 *
 * The line under the chart always describes a day: the one under the pointer,
 * else the picked one, else the last finished one.
 *
 * @param {object} api  useApi(API.HISTORY)
 */

const NO_DAYS = [];
const VISITS = { value: "sessions", unit: ["visit", "visits"] };

const Day = ({ day, today, metric, entry }) => {
  const others = [...METRICS.filter((m) => m.value !== metric.value), VISITS];
  return (
    <>
      <strong>
        {formatFullDay(day.day)}
        {day.day === today && ", so far"}
      </strong>
      {day.state === "counted" ? (
        <>
          <span className="text-fg">{countOf(day[metric.value], metric.unit)}</span>, {others.map((m) => countOf(day[m.value], m.unit)).join(", ")}.
        </>
      ) : day.state === "empty" ? (
        "No events are stored."
      ) : (
        "Not counted yet."
      )}{" "}
      {entry && (
        <HereLink hash={incidentAnchor(entry)}>
          {entry.number ? `Incident ${entry.number}: ${entry.title}` : "The cause is unknown"}
        </HereLink>
      )}
    </>
  );
};

/** The whole period in three sentences: what is normal, what is missing, and whether weekdays matter. */
const Period = ({ history, day, isShown }) => {
  const s = history?.summary;
  if (!s) return null;
  const gap = s.longestGap;
  const answer = historyHeading(history);
  // A day the chart does not reach back to widens it.
  const pick = (value) => ({ set: { day: value, ...(!isShown(value) && { days: null }) }, active: day === value });
  return (
    <>
      <span className="text-fg">
        <Parts parts={answer.parts} filter={(f) => pick(f.value)} />
      </span>{" "}
      {formatNumber(s.daysWithData)} of {formatNumber(s.days)} days have data
      {s.daysPending
        ? `, and ${formatNumber(s.daysPending)} are still to count.`
        : gap
          ? `; the longest gap is ${countOf(gap.days, ["day", "days"])}, ${formatSpanOfDays(gap.from, gap.to)}.`
          : "."}{" "}
      {weekdaySentence(weekdayPattern(history.days, history.to))}
    </>
  );
};

const HistoryFigure = ({ api }) => {
  const history = api.raw;
  const [range, setRange] = useUrlState("days", "all");
  const [figure, setFigure] = useUrlState("figure", "events");
  const [picked, setPicked] = useUrlState("day");
  const [hovered, setHovered] = useState(null);
  const [widthRef, width] = useMeasuredWidth(1280);
  const wide = useMediaQuery("(min-width: 768px)");
  const height = wide ? 310 : 250;

  const all = history?.days ?? NO_DAYS;
  const days = useMemo(() => sliceRange(all, range), [all, range]);
  const listed = useMemo(() => [...INCIDENTS, ...unexplainedGaps(all)], [all]);
  const metric = METRICS.find((m) => m.value === figure) ?? METRICS[0];

  const find = (day) => (day ? days.find((d) => d.day === day) : undefined);
  const chosen = find(picked) ?? days.at(-2) ?? days[0];
  const shown = find(hovered) ?? chosen;

  return (
    <div ref={widthRef}>
      <div className="flex flex-wrap justify-between gap-x-10">
        <SegmentedControl label="Figure" options={METRICS} value={metric.value} onChange={setFigure} />
        <SegmentedControl
          label="Range"
          options={RANGES}
          value={RANGES.some((r) => r.value === range) ? range : "all"}
          onChange={setRange}
        />
      </div>
      {!shown && !api.loading ? (
        <div style={{ minHeight: height }}>
          {api.error ? (
            <ErrorNotice onRetry={api.refetch} className="py-7">
              Could not load the days: {api.error}
            </ErrorNotice>
          ) : (
            <EmptyState title="No history yet." hint="It starts with the first recorded event." />
          )}
        </div>
      ) : (
        <>
          <div className="bleed mt-4">
            <YearChart
              axis
              days={days}
              metric={metric}
              today={history?.to}
              incidents={INCIDENTS}
              incidentHash={incidentAnchor}
              selected={chosen?.day}
              onSelect={setPicked}
              onHover={setHovered}
              height={height}
            />
          </div>
          {/* Room for the longest day, so that moving along the chart moves nothing. */}
          <Readout className="min-h-[138px] min-[380px]:min-h-[115px] sm:min-h-[69px] nav:min-h-[46px]">
            {shown && <Day day={shown} today={history.to} metric={metric} entry={incidentOn(listed, shown.day)} />}
          </Readout>
          <p className="mt-3 min-h-[200px] max-w-[46em] text-fg-muted min-[380px]:min-h-[150px] sm:mt-4 md:min-h-[75px]">
            <Period history={history} day={picked} isShown={(day) => Boolean(find(day))} />
          </p>
          <p className="mt-3 min-h-[46px] text-sm text-fg-subtle sm:min-h-0">
            The numbers mark what broke. Days are in UTC.
            {days.length > 0 && daysPerBar(width, days.length) > 1 && " Each bar is a week, as tall as its median day."}
          </p>
        </>
      )}
    </div>
  );
};

export default memo(HistoryFigure);
