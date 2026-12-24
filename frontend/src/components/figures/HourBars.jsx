import { memo, useState } from "react";
import Readout from "../ui/Readout";
import { formatHourLabel, formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * Events per hour for the past day, as plain bars.
 *
 * @param {Array<{ hour: string, events: number }>} hours  Oldest first.
 */
const HourBars = ({ hours, height = 180 }) => {
  const [hovered, setHovered] = useState(null);
  const values = hours.map((h) => Number(h.events) || 0);
  const peak = Math.max(...values, 1);
  const top = values.indexOf(peak);
  const label = (i) => formatHourLabel(hours[i].hour);
  if (hours.length === 0) return <div style={{ height: height + 78 }} />;
  const at = hovered ?? top;

  return (
    <div>
      <div
        role="img"
        aria-label={`Events per hour over the past 24 hours. The busiest hour started at ${label(top)}, with ${formatNumber(peak)} events.`}
        className="flex items-end gap-1 sm:gap-[7px]"
        style={{ height }}
        onPointerLeave={() => setHovered(null)}
      >
        {values.map((v, i) => (
          // The whole column answers to the pointer; a quiet hour is 2 px tall.
          <div key={hours[i].hour} className="flex h-full flex-1 items-end" onPointerEnter={() => setHovered(i)} onPointerDown={() => setHovered(i)}>
            <div className={cx("min-h-0.5 w-full", i === hovered ? "bg-honey" : "bg-data")} style={{ height: `${(v / peak) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-2xs tabular-nums text-fg-subtle" aria-hidden="true">
        <span>{label(0)}</span>
        <span>{label(Math.floor(hours.length / 2))}</span>
        <span>{label(hours.length - 1)}</span>
      </div>
      <Readout>
        <strong>{label(at)}</strong>
        {formatNumber(values[at])} events{hovered == null ? ", the busiest hour" : " in this hour"}.
      </Readout>
    </div>
  );
};

export default memo(HourBars);
