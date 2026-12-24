import { memo } from "react";
import Panel from "./ui/Panel";
import { EmptyState, ErrorNotice, Skeleton } from "./ui/states";
import { formatNumber } from "../lib/format";
import { weekdayPattern } from "../lib/history";

/**
 * Do the attackers keep a working week? A person at a keyboard would, so the
 * answer says who is on the other end.
 */

// With some fifty days behind each median, chance alone can put close to a
// fifth between the busiest and the quietest. Below this it is not a pattern.
const NOTICEABLE = 0.25;

const WeekdayPanel = ({ history, loading, error }) => {
  const pattern = history?.days ? weekdayPattern(history.days, history.to) : null;

  return (
    <Panel title="By weekday" description="The median number of events on each day of the week.">
      {!pattern ? (
        error && !history ? (
          <ErrorNotice>Failed to load: {error}</ErrorNotice>
        ) : loading && !history ? (
          <Skeleton rows={9} className="min-h-[19.5rem]" />
        ) : (
          <EmptyState title="Not enough days to compare yet." />
        )
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">
            {pattern.spread != null && pattern.spread < NOTICEABLE ? (
              <>
                There is hardly a weekly rhythm. The busiest weekday, {pattern.top.name}, is only{" "}
                <span className="font-medium text-fg">{Math.round(pattern.spread * 100)}%</span> above the quietest,{" "}
                {pattern.bottom.name}.
              </>
            ) : (
              <>
                {pattern.top.name} is the busiest
                {pattern.spread != null && (
                  <>
                    , <span className="font-medium text-fg">{Math.round(pattern.spread * 100)}%</span> above{" "}
                    {pattern.bottom.name}, the quietest
                  </>
                )}
                .
              </>
            )}
          </p>
          <ol className="space-y-2.5">
            {pattern.rows.map((r) => (
              <li key={r.name} title={`Median of ${r.days} days`}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-fg">{r.name}</span>
                  <span className="tabular-nums text-fg-muted">{formatNumber(r.median)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-3">
                  <div
                    className="h-full rounded-full bg-accent/70"
                    style={{ width: `${pattern.top.median ? (r.median / pattern.top.median) * 100 : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Panel>
  );
};

export default memo(WeekdayPanel);
