import { memo, useState } from "react";
import { useMeasuredWidth } from "../hooks/useMeasuredWidth";
import { formatClock } from "../lib/format";

/**
 * One reading over the last 24 hours: a name, its range, a thin line. Pointing
 * at the line swaps the range for that half hour's average. The current value
 * is not repeated here, because the newest average would differ from it by a
 * few tenths and look like a mistake.
 *
 * The scale runs from the lowest reading to the highest, never tighter than
 * `span`: a processor idling between 50 and 51 degrees should look flat. The
 * line breaks where no report arrived.
 *
 * @param {Array<{at: string}>} series  half-hour buckets, oldest first
 * @param {string} field                which reading to draw
 * @param {number} span                 smallest range the scale may cover
 * @param {function} format             value -> text, without its unit
 * @param {string} [unit]               said once for a range: "36.1 to 38.7 °C"
 */

const H = 56;
const PAD = 4;

const VitalChart = ({ label, series, field, span, format, unit = "" }) => {
  const [containerRef, W] = useMeasuredWidth(280);
  const [hover, setHover] = useState(null);

  const values = series.map((p) => p[field]);
  const known = values.filter((v) => v != null);
  if (known.length === 0) return null;

  const low = Math.min(...known);
  const high = Math.max(...known);
  const pad = Math.max(0, (span - (high - low)) / 2);
  const min = Math.max(0, low - pad);
  const max = Math.max(high + pad, min + span);

  const x = (i) => ((i + 0.5) / values.length) * W;
  const y = (v) => PAD + (1 - (v - min) / (max - min)) * (H - PAD * 2);

  let path = "";
  values.forEach((v, i) => {
    if (v == null) return;
    path += `${values[i - 1] == null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
  });
  // A half hour with silence on both sides: a line needs two points, a round
  // cap on a zero-length one draws the dot.
  const lonely = values.flatMap((v, i) => (v != null && values[i - 1] == null && values[i + 1] == null ? [i] : []));

  const at = hover != null && values[hover] != null ? hover : null;
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * values.length);
    setHover(Math.min(Math.max(i, 0), values.length - 1));
  };

  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg-muted">{label}</span>
        <span className="whitespace-nowrap tabular-nums text-fg-subtle">
          {at != null ? (
            <>
              {formatClock(series[at].at)} <span className="ml-1 text-fg">{format(values[at]) + unit}</span>
            </>
          ) : low === high ? (
            // Only once there is most of a day to say it about.
            `${format(low)}${unit}${values.filter((v) => v != null).length >= values.length * 0.9 ? " all day" : ""}`
          ) : (
            `${format(low)} to ${format(high)}${unit}`
          )}
        </span>
      </figcaption>
      <div ref={containerRef} className="mt-1.5 touch-pan-y" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block max-w-full"
          role="img"
          aria-label={`${label}, last 24 hours: between ${format(low)} and ${format(high)}${unit}.`}
        >
          <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} stroke="rgb(var(--line))" />
          <path
            d={path + lonely.map((i) => `M${x(i).toFixed(1)},${y(values[i]).toFixed(1)}h0`).join(" ")}
            data-series="line"
            fill="none"
            stroke="rgb(var(--accent))"
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {at != null && (
            <circle cx={x(at)} cy={y(values[at])} r="3" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="1.5" />
          )}
        </svg>
      </div>
    </figure>
  );
};

export default memo(VitalChart);
