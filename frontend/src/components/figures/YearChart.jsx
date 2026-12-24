import { memo, useMemo, useState } from "react";
import HereLink from "../ui/HereLink";
import { useMeasuredWidth } from "../../hooks/useMeasuredWidth";
import { axisTicks } from "../../lib/axis";
import { formatCompact } from "../../lib/format";
import { METRICS, axisLabels, countOf, daysPerBar, formatFullDay, incidentOn, runsOf, spreadMarkers } from "../../lib/history";

/**
 * One bar per day since the honeypot went online, with a number over every day
 * something was broken. Made to run the width of the window: put it in a
 * .bleed.
 *
 * <YearChart days={history.days} today={history.to} incidents={INCIDENTS}
 *            selected={day} onSelect={setDay} onHover={setHovered} />
 *
 * A day without data has no bar and a bracket over it that says so, since a
 * bar of no height and a missing bar would look the same. Today is still
 * filling up, so its bar is an outline.
 *
 * Where a day would be thinner than a hair, on a phone, a bar is a week and
 * its height the median day of that week. The pointer and the keyboard still
 * move by single days.
 *
 * It is one slider to the keyboard, with a day as the value. Hovering reports
 * a day without selecting it; a click or an arrow key selects. The caller
 * writes out the day, in a <Readout>.
 *
 * @param {Array<object>} days       /history days, oldest first
 * @param {object} [metric]          one of METRICS, events unless given
 * @param {string|null} [today]      the unfinished day
 * @param {Array<object>} [incidents]  each with from, to and number
 * @param {function} [incidentHash]  (incident) => id of its entry on this page,
 *   which makes its number a link there
 * @param {string} [selected]        selected day, or none
 * @param {function} [onSelect]      (day) => void
 * @param {function} [onHover]       (day | null) => void
 * @param {boolean} [axis]           figures on the left, for reading and not for the shape
 */

const NUMBERS = 34; // above the plot, for the incident numbers
const LABELS = 26; // below it
const PAGE = 30;
const LINK = 24; // the least a finger or a shaky hand needs

const median = (values) => {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)] ?? null;
};

const YearChart = ({
  days,
  metric = METRICS[0],
  today = null,
  incidents = [],
  incidentHash,
  selected,
  onSelect,
  onHover,
  axis = false,
  height = 290,
}) => {
  const [ref, W] = useMeasuredWidth(1280);
  const [hover, setHover] = useState(null);

  const n = days.length;
  const plotH = height - NUMBERS - LABELS;
  const base = NUMBERS + plotH;
  const slot = W / Math.max(n, 1);
  const perBar = daysPerBar(W, n);

  const bars = useMemo(() => {
    const out = [];
    for (let i = 0; i < n; i += perBar) {
      const group = days.slice(i, i + perBar);
      out.push({
        from: i,
        to: i + group.length - 1,
        value: perBar === 1 ? group[0][metric.value] : median(group.map((d) => d[metric.value]).filter((v) => v != null)),
        broken: group.some((d) => incidentOn(incidents, d.day)),
      });
    }
    return out;
  }, [days, n, perBar, metric, incidents]);
  const empty = useMemo(() => runsOf(days, "empty"), [days]);

  if (n === 0) return <div ref={ref} style={{ height }} />;

  const peak = Math.max(...bars.map((b) => b.value ?? 0), 1);
  const ticks = axisTicks(peak);
  const max = axis ? ticks.at(-1) : peak;
  const x = (i) => i * slot;
  const tickY = (t) => base - (t / max) * plotH;
  const h = (v) => (v == null ? 0 : v === 0 ? 0 : Math.max(1.5, (v / max) * plotH));
  const gap = slot * perBar > 6 ? 1.5 : 1;
  const barWidth = Math.max(slot * perBar - gap, 0.8);
  const rect = (b) => `M${x(b.from).toFixed(2)} ${base}v${(-h(b.value)).toFixed(1)}h${barWidth.toFixed(2)}V${base}z`;
  const isToday = (b) => perBar === 1 && days[b.from].day === today;
  const path = (test) => bars.filter((b) => b.value && !isToday(b) && test(b)).map(rect).join("");
  const last = bars.at(-1);

  const marked = incidents
    .map((inc) => {
      const from = days.findIndex((d) => d.day >= inc.from);
      const to = days.findLastIndex((d) => d.day <= inc.to);
      return { ...inc, from, to };
    })
    .filter((inc) => inc.from !== -1 && inc.to >= inc.from);
  const markerX = spreadMarkers(marked.map((inc) => x(inc.from) + slot / 2), incidentHash ? LINK : 19, W - 12);
  const barAt = (i) => bars[Math.floor(i / perBar)];

  const selectedAt = days.findIndex((d) => d.day === selected);
  const cursor = hover != null && hover < n ? hover : selectedAt;
  const phone = W < 768;
  // First and last keep clear of the window's edge.
  const labels = axisLabels(days, Math.max(2, Math.floor(W / (phone ? 78 : 66)))).filter((l) => x(l.i) > 6 && x(l.i) < W - 34);

  const indexFrom = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(Math.max(Math.floor(((e.clientX - box.left) / box.width) * n), 0), n - 1);
  };
  const point = (i) => {
    setHover(i);
    onHover?.(i == null ? null : days[i].day);
  };
  const onKeyDown = (e) => {
    const from = selectedAt === -1 ? n - 1 : selectedAt;
    const to = {
      ArrowLeft: from - 1,
      ArrowDown: from - 1,
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      PageDown: from - PAGE,
      PageUp: from + PAGE,
      Home: 0,
      End: n - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    point(null);
    onSelect?.(days[Math.min(Math.max(to, 0), n - 1)].day);
  };

  const current = days[selectedAt === -1 ? n - 1 : selectedAt];
  const incidentNow = incidentOn(incidents, current.day);
  const valueText =
    current.state === "counted"
      ? countOf(current[metric.value], metric.unit)
      : current.state === "empty"
        ? "no events stored"
        : "not counted yet";

  const chart = (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={`${metric.title}. Arrow keys move by a day, Page Up and Page Down by a month.`}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={selectedAt === -1 ? n - 1 : selectedAt}
      aria-valuetext={`${formatFullDay(current.day)}: ${valueText}${incidentNow ? `. Incident: ${incidentNow.title}` : ""}`}
      onKeyDown={onKeyDown}
      // pan-y: a vertical swipe still scrolls the page on a phone, and a
      // horizontal one moves along the chart. The ring is drawn inside, where
      // a chart as wide as the window has room for it.
      className="relative w-full cursor-crosshair touch-pan-y select-none focus-visible:-outline-offset-2"
      style={{ height }}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className="block"
        aria-hidden="true"
        onPointerMove={(e) => point(indexFrom(e))}
        onPointerLeave={() => point(null)}
        onPointerCancel={() => point(null)}
        onClick={(e) => onSelect?.(days[indexFrom(e)].day)}
      >
        {/* Something to hit between the bars. */}
        <rect width={W} height={height} fill="transparent" />
        {axis &&
          ticks.slice(1).map((t) => <path key={t} d={`M0 ${tickY(t)}H${W}`} stroke="rgb(var(--line))" />)}

        <path data-series="days" d={path((b) => !b.broken)} fill="rgb(var(--data))" />
        <path data-series="broken" d={path((b) => b.broken)} fill="rgb(var(--honey))" />
        {isToday(last) && last.value > 0 && (
          <path data-series="today" d={rect(last)} fill="none" stroke="rgb(var(--accent))" />
        )}
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} stroke="rgb(var(--line-strong))" />
        {axis &&
          ticks.slice(1).map((t) => (
            // Over the bars, which on a phone start right at the edge.
            <text key={t} x={phone ? 8 : 14} y={tickY(t) - 6} fontSize="13" fill="rgb(var(--fg-muted))" stroke="rgb(var(--canvas))" strokeWidth="4" paintOrder="stroke">
              {formatCompact(t)}
            </text>
          ))}

        {empty.map((r) => {
          const [a, b] = [x(r.start), x(r.end + 1)];
          const mid = (a + b) / 2;
          // Only a gap wide enough to notice is worth a word.
          const named = r.end - r.start >= 5 && n > 60;
          return (
            <g key={r.start} data-series="empty">
              <path d={`M${a + 0.5} ${base - 5}v-5H${b - 0.5}v5`} fill="none" stroke="rgb(var(--line-strong))" />
              {named && (
                <>
                  <path d={`M${mid} ${base - 10}v${-plotH * 0.38}`} stroke="rgb(var(--line-strong))" />
                  <text x={mid + 3} y={base - 18 - plotH * 0.38} textAnchor="end"
                    fontSize="13"
                    fill="rgb(var(--fg-muted))"
                    // It can stand over the bars beside the gap.
                    stroke="rgb(var(--canvas))"
                    strokeWidth="5"
                    paintOrder="stroke"
                  >
                    no data
                  </text>
                </>
              )}
            </g>
          );
        })}

        {marked.map((inc, k) => {
          const at = x(inc.from) + slot / 2;
          const top = base - h(barAt(inc.from).value) - 7;
          return (
            <g key={inc.id} data-series="incident">
              <path
                d={`M${markerX[k].toFixed(1)} 26V${(NUMBERS + plotH * 0.24).toFixed(1)}L${at.toFixed(1)} ${(NUMBERS + plotH * 0.36).toFixed(1)}V${Math.max(top, NUMBERS + plotH * 0.36).toFixed(1)}`}
                fill="none"
                stroke="rgb(var(--honey))"
                strokeWidth="1.25"
                strokeOpacity="0.75"
              />
              {!incidentHash && (
                <text x={markerX[k]} y="18" textAnchor="middle" fontSize="15" fontWeight="600" fill="rgb(var(--honey))">
                  {inc.number}
                </text>
              )}
            </g>
          );
        })}

        {labels.map((l) => (
          <text key={l.i} x={x(l.i)} y={height - 5} fontSize="13" fill="rgb(var(--fg-subtle))">
            {l.text}
          </text>
        ))}

        {cursor >= 0 && (
          <line
            data-series="cursor"
            x1={x(cursor) + slot / 2}
            x2={x(cursor) + slot / 2}
            y1={NUMBERS}
            y2={base}
            stroke="rgb(var(--fg))"
            strokeOpacity="0.7"
            pointerEvents="none"
          />
        )}
      </svg>
    </div>
  );
  if (!incidentHash) return chart;

  // Beside the slider and not in it: nothing inside a slider can be reached.
  return (
    <div className="relative">
      {chart}
      {marked.map((inc, k) => (
        <HereLink
          key={inc.id}
          hash={incidentHash(inc)}
          plain
          aria-label={`Incident ${inc.number}: ${inc.title}`}
          onPointerEnter={() => point(inc.from)}
          onPointerLeave={() => point(null)}
          onFocus={() => point(inc.from)}
          onBlur={() => point(null)}
          className="absolute top-0 flex h-[26px] items-center justify-center text-sm font-semibold text-honey hover:underline focus-visible:-outline-offset-2"
          style={{ left: markerX[k] - LINK / 2, width: LINK }}
        >
          {inc.number}
        </HereLink>
      ))}
    </div>
  );
};

export default memo(YearChart);
