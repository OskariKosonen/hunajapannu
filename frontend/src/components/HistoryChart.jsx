import { memo, useId, useMemo, useState } from "react";
import { useMeasuredWidth } from "../hooks/useMeasuredWidth";
import { axisTicks } from "../lib/axis";
import { formatCompact } from "../lib/format";
import { axisLabels, countOf, formatFullDay, incidentOn, runsOf, spreadMarkers } from "../lib/history";

/**
 * One value per day, for up to a few years.
 *
 * The line breaks where there is no data, and the days behind the break are
 * shaded: a line that dropped to zero, or bridged the hole, would each tell a
 * different lie about an outage. Today is still filling up, so the last
 * segment is dashed.
 *
 * It is one slider to the keyboard, with a day as the value. Hovering reports
 * a day without selecting it; a click or an arrow key selects. The readout is
 * the caller's, above the chart, because a tooltip on a phone sits under the
 * finger that asked for it.
 *
 * @param {Array<object>} days       the visible days, oldest first
 * @param {{value, unit}} metric     which figure to draw
 * @param {string|null} today        the unfinished day, drawn dashed
 * @param {Array<object>} incidents  numbered as they are listed; `number` is shown
 * @param {string} selected          selected day
 * @param {function} onSelect        (day) => void
 * @param {function} onHover         (day | null) => void
 */

const MARKER = 9;
const PAGE = 30;

const HistoryChart = ({ days, metric, today, incidents, selected, onSelect, onHover, height = 300 }) => {
  const id = useId();
  const [containerRef, W] = useMeasuredWidth(900);
  const [hover, setHover] = useState(null);

  const H = height;
  const PAD = { top: 30, right: 10, bottom: 24, left: 40 };
  const plotW = Math.max(W - PAD.left - PAD.right, 1);
  const plotH = Math.max(H - PAD.top - PAD.bottom, 1);
  const base = PAD.top + plotH;

  const n = days.length;
  const stepW = plotW / n;
  const values = days.map((d) => d[metric.value]);
  const peak = Math.max(...values.filter((v) => v != null), 1);
  const ticks = axisTicks(peak);
  const axisMax = ticks[ticks.length - 1];

  // Each day owns a slot and its point sits in the middle, so a one-day gap
  // has a width and a one-day range has somewhere to go.
  const x = (i) => PAD.left + (i + 0.5) * stepW;
  const y = (v) => base - (v / axisMax) * plotH;

  const counted = useMemo(() => runsOf(days, "counted"), [days]);
  const empty = useMemo(() => runsOf(days, "empty"), [days]);
  const pending = useMemo(() => runsOf(days, "pending"), [days]);
  const labels = axisLabels(days, Math.max(2, Math.floor(plotW / 66)));

  // Today's own segment is drawn apart from the finished days.
  const lines = counted.map(({ start, end }) => {
    const last = days[end].day === today ? end - 1 : end;
    const points = [];
    for (let i = start; i <= last; i++) points.push(`${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`);
    return { start, last, points };
  });
  const todayAt = days[n - 1]?.day === today && values[n - 1] != null ? n - 1 : -1;
  const beforeToday = todayAt > 0 && values[todayAt - 1] != null;

  const shown = incidents
    .map((inc) => {
      const from = days.findIndex((d) => d.day >= inc.from);
      let to = -1;
      days.forEach((d, i) => {
        if (d.day <= inc.to) to = i;
      });
      return { ...inc, from, to };
    })
    .filter((inc) => inc.from !== -1 && inc.to >= inc.from);
  const markerX = spreadMarkers(
    shown.map((inc) => (x(inc.from) + x(inc.to)) / 2),
    MARKER * 2 + 2,
    W - PAD.right - MARKER
  );

  const selectedAt = days.findIndex((d) => d.day === selected);
  const cursor = hover != null && hover < n ? hover : selectedAt;

  const indexFrom = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left - PAD.left) / stepW);
    return Math.min(Math.max(i, 0), n - 1);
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
    onSelect(days[Math.min(Math.max(to, 0), n - 1)].day);
  };

  const current = days[selectedAt === -1 ? n - 1 : selectedAt];
  const incidentNow = incidentOn(incidents, current.day);
  const valueText =
    current.state === "counted"
      ? countOf(current[metric.value], metric.unit)
      : current.state === "empty"
        ? "no events stored"
        : "not counted yet";

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={`${metric.title}. Arrow keys move by a day, Page Up and Page Down by a month.`}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={selectedAt === -1 ? n - 1 : selectedAt}
      aria-valuetext={`${formatFullDay(current.day)}: ${valueText}${incidentNow ? `. Incident: ${incidentNow.title}` : ""}`}
      onKeyDown={onKeyDown}
      // pan-y: a vertical swipe still scrolls the page on a phone, and a
      // horizontal one moves along the chart.
      className="relative w-full cursor-crosshair touch-pan-y select-none rounded"
      style={{ height }}
    >
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="block max-w-full"
        aria-hidden="true"
        onPointerMove={(e) => point(indexFrom(e))}
        onPointerLeave={() => point(null)}
        onPointerCancel={() => point(null)}
        onClick={(e) => onSelect(days[indexFrom(e)].day)}
      >
        <defs>
          <linearGradient id={`${id}-area`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity="0.28" />
            <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity="0.02" />
          </linearGradient>
          <pattern id={`${id}-empty`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="rgb(var(--surface-2))" />
            <line x1="0" x2="0" y1="0" y2="6" stroke="rgb(var(--line-strong))" strokeWidth="2.5" />
          </pattern>
        </defs>

        {/* Behind everything: when things were broken, and when nothing came. */}
        {shown.map((inc) => (
          <rect
            key={inc.id}
            data-series="incident"
            x={PAD.left + inc.from * stepW}
            y={PAD.top}
            width={Math.max((inc.to - inc.from + 1) * stepW, 2)}
            height={plotH}
            fill="rgb(var(--warn))"
            fillOpacity="0.14"
          />
        ))}
        {empty.map((r) => (
          <rect
            key={`e${r.start}`}
            data-series="empty"
            x={PAD.left + r.start * stepW}
            y={PAD.top}
            width={Math.max((r.end - r.start + 1) * stepW, 2)}
            height={plotH}
            fill={`url(#${id}-empty)`}
          />
        ))}
        {pending.map((r) => (
          <rect
            key={`p${r.start}`}
            data-series="pending"
            x={PAD.left + r.start * stepW}
            y={PAD.top}
            width={(r.end - r.start + 1) * stepW}
            height={plotH}
            fill="rgb(var(--surface-2))"
          />
        ))}

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="rgb(var(--line))"
              strokeDasharray={t === 0 ? undefined : "2 4"}
            />
            <text x={PAD.left - 7} y={y(t) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--fg-subtle))">
              {formatCompact(t)}
            </text>
          </g>
        ))}

        {lines.map(({ start, last, points }) =>
          points.length === 0 ? null : points.length === 1 ? (
            // One day between two gaps has no line to be part of.
            <circle key={start} data-series="line" cx={x(start)} cy={y(values[start])} r="2" fill="rgb(var(--accent))" />
          ) : (
            <g key={start}>
              <path
                d={`M${points.join(" L")} L${x(last).toFixed(1)},${base} L${x(start).toFixed(1)},${base} Z`}
                fill={`url(#${id}-area)`}
              />
              <path
                d={`M${points.join(" L")}`}
                data-series="line"
                fill="none"
                stroke="rgb(var(--accent))"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>
          )
        )}
        {todayAt !== -1 && (
          <g data-series="today">
            {beforeToday && (
              <line
                x1={x(todayAt - 1)}
                y1={y(values[todayAt - 1])}
                x2={x(todayAt)}
                y2={y(values[todayAt])}
                stroke="rgb(var(--accent))"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
            )}
            <circle
              cx={x(todayAt)}
              cy={y(values[todayAt])}
              r="2.5"
              fill="rgb(var(--surface))"
              stroke="rgb(var(--accent))"
              strokeWidth="1.5"
            />
          </g>
        )}

        {/* Numbers rather than names: four incidents inside three months leave
            no room for names on a phone. The list below spells them out. */}
        {shown.map((inc, k) => {
          const center = (x(inc.from) + x(inc.to)) / 2;
          return (
            <g key={inc.id}>
              <line
                x1={markerX[k]}
                y1={MARKER * 2 + 1}
                x2={center}
                y2={PAD.top}
                stroke="rgb(var(--warn))"
                strokeOpacity="0.6"
              />
              <circle cx={markerX[k]} cy={MARKER + 1} r={MARKER} fill="rgb(var(--surface-2))" stroke="rgb(var(--warn))" strokeOpacity="0.6" />
              <text x={markerX[k]} y={MARKER + 5} textAnchor="middle" fontSize="11" fontWeight="600" fill="rgb(var(--warn))">
                {inc.number}
              </text>
            </g>
          );
        })}

        {labels.map((l) => {
          const px = x(l.i);
          // The left margin has room for half a label, the right one has not.
          return (
            <text key={l.i} x={px} y={H - 6} textAnchor={px > W - PAD.right - 24 ? "end" : "middle"} fontSize="11" fill="rgb(var(--fg-subtle))">
              {l.text}
            </text>
          );
        })}

        {cursor >= 0 && (
          <g pointerEvents="none" data-series="cursor">
            <line x1={x(cursor)} x2={x(cursor)} y1={PAD.top} y2={base} stroke="rgb(var(--fg-muted))" strokeOpacity="0.6" />
            {values[cursor] != null && (
              <circle
                cx={x(cursor)}
                cy={y(values[cursor])}
                r="4"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--accent))"
                strokeWidth="2"
              />
            )}
          </g>
        )}
      </svg>
    </div>
  );
};

export default memo(HistoryChart);
