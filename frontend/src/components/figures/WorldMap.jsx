import { memo, useMemo, useState } from "react";
import world from "../../assets/world.json";
import Readout from "../ui/Readout";
import { usePick } from "../../hooks/usePick";
import { useMeasuredWidth } from "../../hooks/useMeasuredWidth";
import { pickKey } from "../../lib/picks";
import { countryName, formatNumber } from "../../lib/format";
import { NO_EVENTS, stepFor } from "../../lib/mapScale";
import { originFact, shareOf } from "../../lib/origins";

/**
 * Events by country, shaded by power of ten. See lib/mapScale.js for the
 * shades and MapKey.jsx for what they stand for.
 *
 * <WorldMap countries={rows} total={summary.lifetimeEvents} />
 *
 * One country is always marked: the one being followed, or the one that sends
 * the most. It gets a ring and its name as well as the honey, because on a
 * phone the Netherlands is three pixels wide, and because a colour alone is
 * nothing to somebody who does not see it.
 *
 * One slider to the keyboard, from the country with the most events down.
 * Enter follows the one it is on, as a click does.
 *
 * Outlines come from scripts/build-world-map.mjs.
 *
 * @param {Array<object>} countries  /top-countries, all of them, most first
 * @param {number} [total]           every event there is, for the shares
 */
const PAGE = 10;
// How near a finger has to be to a country that is smaller than a finger.
const REACH = 16;

/** The middle, the top and the size of a country's largest piece. */
function placeOf(d) {
  let best = null;
  for (const ring of d.split("z").filter(Boolean)) {
    const [, x0, y0, rest] = ring.match(/^M([-\d.]+) ([-\d.]+)l(.*)$/) ?? [];
    if (!rest) continue;
    let [x, y] = [Number(x0), Number(y0)];
    let [left, right, top, bottom] = [x, x, y, y];
    const steps = rest.trim().split(" ").map(Number);
    for (let i = 0; i + 1 < steps.length; i += 2) {
      x += steps[i];
      y += steps[i + 1];
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const size = Math.max(right - left, bottom - top);
    if (!best || size > best.size) best = { x: (left + right) / 2, y: (top + bottom) / 2, top, size };
  }
  return best;
}
const PLACES = Object.fromEntries([
  ...Object.entries(world.shapes).filter(([iso]) => iso !== "none").map(([iso, d]) => [iso, placeOf(d)]),
  ...Object.entries(world.dots).map(([iso, [x, y]]) => [iso, { x, y, top: y, size: 0 }]),
]);

/** Everything that does not change while the pointer moves. */
const Countries = memo(function Countries({ byIso }) {
  const look = (iso) => {
    const step = stepFor(byIso[iso]?.total);
    return step ? { fill: step.color, stroke: "rgb(var(--canvas))", strokeWidth: 0.5 } : { ...NO_EVENTS, strokeWidth: 0.7 };
  };
  return (
    <>
      {Object.entries(world.shapes).map(([iso, d]) => (
        // Without a fill a shape has no inside to point at.
        <path key={iso} d={d} data-iso={iso === "none" ? undefined : iso} pointerEvents="all" {...look(iso)} />
      ))}
      {Object.entries(world.dots).map(([iso, [x, y]]) =>
        byIso[iso] ? <circle key={iso} data-iso={iso} cx={x} cy={y} r={3.5} {...look(iso)} /> : null
      )}
    </>
  );
});

/** A ring, a line up from it and a name. `px` is one screen pixel in map units. */
const Marker = ({ iso, px, color, lit }) => {
  const place = PLACES[iso];
  if (!place) return null;
  const { x, y, top, size } = place;
  const shape = world.shapes[iso];
  // A ring around what is too small to be seen. A large country is its own mark.
  const r = size / px < 28 ? 8 * px : 0;
  const up = (1 / px < 0.6 ? 10 : 26) * px;
  // Above the country, unless that is off the map.
  const labelY = Math.max(r > 0 ? y - r - up : top - 6 * px, 14 * px);
  const line = r > 0 && y - r - labelY > 6 * px;
  const anchor = x < 120 ? "start" : x > world.width - 120 ? "end" : "middle";
  return (
    <g pointerEvents="none" data-marker={iso}>
      {shape && (
        <path d={shape} fill={lit ? color : "none"} stroke={lit ? "rgb(var(--canvas))" : color} strokeWidth={(lit ? 0.5 : 1.6) * px} />
      )}
      {!shape && <circle cx={x} cy={y} r={3.5} fill={color} />}
      {r > 0 && <circle cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={1.6 * px} />}
      {line && <path d={`M${x} ${y - r}V${labelY + 4 * px}`} stroke={color} strokeWidth={1.6 * px} />}
      <text
        x={x}
        y={labelY}
        textAnchor={anchor}
        fill={color}
        stroke="rgb(var(--canvas))"
        strokeWidth={4 * px}
        strokeLinejoin="round"
        paintOrder="stroke"
        style={{ fontSize: 14 * px }}
        className="font-medium"
      >
        {countryName(iso)}
      </text>
    </g>
  );
};

const WorldMap = ({ countries, total }) => {
  const { pick, toggle } = usePick();
  const [ref, width] = useMeasuredWidth(world.width);
  const [pointed, setPointed] = useState(null);
  const px = world.width / width;

  const byIso = useMemo(() => Object.fromEntries(countries.map((c, i) => [c.country_iso, { ...c, rank: i + 1 }])), [countries]);
  const followed = pick?.kind === "cc" ? pick.value : null;
  const marked = followed ?? countries[0]?.country_iso ?? null;
  const shown = pointed ?? marked;
  const row = byIso[shown];

  const describe = (r) => `${originFact(r, shareOf(r.total, total))} Number ${formatNumber(r.rank)} of ${formatNumber(countries.length)}.`;

  const isoAt = (e) => {
    const on = e.target.dataset?.iso ?? null;
    // From nativeEvent: React does not pass a click's pointer type on.
    if (e.nativeEvent.pointerType !== "touch") return on;
    // A fingertip covers half of Europe: take the nearest small country.
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [(e.clientX - box.left) * px, (e.clientY - box.top) * px];
    const near = Object.keys(byIso)
      .filter((iso) => PLACES[iso] && PLACES[iso].size / px < REACH)
      .map((iso) => ({ iso, away: Math.hypot(PLACES[iso].x - x, PLACES[iso].y - y) / px }))
      .sort((a, b) => a.away - b.away)[0];
    return near && near.away < REACH / 2 ? near.iso : on;
  };
  const follow = (iso) => byIso[iso] && toggle(pickKey("cc", iso));

  const at = row?.rank ?? 1;
  const onKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      follow(shown);
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, PageDown: PAGE, PageUp: -PAGE, Home: -Infinity, End: Infinity }[e.key];
    if (!step || countries.length === 0) return;
    e.preventDefault();
    const next = Math.min(countries.length, Math.max(1, at + step));
    setPointed(countries[next - 1].country_iso);
  };

  return (
    <div>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="World map. Arrow keys go through the countries, from the one with the most events down. Enter follows one."
        aria-valuemin={1}
        aria-valuemax={Math.max(1, countries.length)}
        aria-valuenow={at}
        aria-valuetext={row ? `${countryName(shown)}: ${describe(row)}${followed === shown ? " Following." : ""}` : "No countries yet"}
        onKeyDown={onKeyDown}
        onBlur={() => setPointed(null)}
      >
        <svg
          viewBox={`0 0 ${world.width} ${world.height}`}
          className="block h-auto w-full cursor-pointer overflow-visible"
          aria-hidden="true"
          onPointerMove={(e) => setPointed(isoAt(e))}
          onPointerDown={(e) => setPointed(isoAt(e))}
          // A finger leaves as soon as it lifts, and what it pointed at stays.
          onPointerLeave={(e) => e.pointerType !== "touch" && setPointed(null)}
          onClick={(e) => follow(isoAt(e))}
        >
          <Countries byIso={byIso} />
          {marked && <Marker iso={marked} px={px} color="rgb(var(--honey))" lit />}
          {pointed && pointed !== marked && <Marker iso={pointed} px={px} color="rgb(var(--fg))" />}
        </svg>
      </div>
      <Readout>
        {shown && (
          <>
            <strong>{countryName(shown)}</strong>
            {row ? describe(row) : countries.length > 0 && "No events from there."}
          </>
        )}
      </Readout>
    </div>
  );
};

export default memo(WorldMap);
