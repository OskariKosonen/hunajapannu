import { memo, useMemo, useState } from "react";
import world from "../assets/world.json";
import { countryInProse, countryName, formatNumber } from "../lib/format";

/**
 * Attacks by country, shaded.
 *
 * Shaded by power of ten, not in proportion: the Netherlands alone sent over a
 * fifth of everything, and on a linear scale it would be the only country with
 * any colour. The table below carries the exact figures, so the map is one
 * image to a screen reader and the table is how it is read.
 *
 * What the pointer is on is written on a fixed line above the map rather than
 * in a floating box, which works the same for a tap and never covers the
 * country being read.
 *
 * Outlines come from scripts/build-world-map.mjs.
 */

// One hue, dark to light. Opacity over the panel, so it follows the theme.
const STEPS = [
  { from: 1, label: "1", alpha: 0.14 },
  { from: 100, label: "100", alpha: 0.28 },
  { from: 1_000, label: "1k", alpha: 0.44 },
  { from: 10_000, label: "10k", alpha: 0.62 },
  { from: 100_000, label: "100k", alpha: 0.8 },
  { from: 1_000_000, label: "1M", alpha: 1 },
];
const shade = (alpha) => `rgb(var(--accent) / ${alpha})`;
const NONE = "rgb(var(--surface-3))";
const fillFor = (total) => {
  const step = STEPS.findLast((s) => total >= s.from);
  return step ? shade(step.alpha) : NONE;
};

const WorldMap = ({ countries, total }) => {
  const [active, setActive] = useState(null);
  const byIso = useMemo(
    () => Object.fromEntries(countries.map((c) => [c.country_iso, { total: Number(c.total), ips: Number(c.unique_ips) }])),
    [countries]
  );
  const top = countries[0];
  const row = active ? byIso[active] : null;

  const props = (iso) => ({
    "data-iso": iso,
    fill: fillFor(byIso[iso]?.total ?? 0),
    stroke: active === iso ? "rgb(var(--fg))" : "rgb(var(--surface))",
    strokeWidth: active === iso ? 1.2 : 0.5,
  });
  const pick = (e) => setActive(e.target.dataset?.iso || null);

  return (
    <figure>
      <figcaption className="min-h-10 text-sm text-fg-muted sm:min-h-5" aria-hidden={active ? "true" : undefined}>
        {active ? (
          <>
            <span className="font-medium text-fg">{countryName(active)}</span>{" "}
            {row ? (
              <span className="tabular-nums">
                {formatNumber(row.total)} attacks from {formatNumber(row.ips)}{" "}
                {row.ips === 1 ? "address" : "addresses"}
                {total ? `, ${((row.total / total) * 100).toFixed(1)}% of all` : ""}
              </span>
            ) : (
              "no attacks recorded"
            )}
          </>
        ) : top ? (
          `Attacks have come from ${formatNumber(countries.length)} countries and territories, most of all from ${countryInProse(top.country_iso)}.`
        ) : null}
      </figcaption>
      <svg
        viewBox={`0 0 ${world.width} ${world.height}`}
        className="mt-3 block h-auto w-full"
        role="img"
        aria-label={`World map of attacks by country${top ? `. Most came from ${countryInProse(top.country_iso)}` : ""}. The table below has every figure.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      >
        {Object.entries(world.shapes).map(([iso, d]) =>
          iso === "none" ? (
            <path key={iso} d={d} fill={NONE} stroke="rgb(var(--surface))" strokeWidth={0.5} />
          ) : (
            <path key={iso} d={d} {...props(iso)} />
          )
        )}
        {/* An outline drawn on top, since a neighbour painted later hides half of it. */}
        {active && world.shapes[active] && (
          <path d={world.shapes[active]} fill="none" stroke="rgb(var(--fg))" strokeWidth={1.2} pointerEvents="none" />
        )}
        {Object.entries(world.dots).map(([iso, [x, y]]) =>
          byIso[iso] ? (
            <circle key={iso} cx={x} cy={y} r={active === iso ? 5 : 4} {...props(iso)} strokeWidth={1} />
          ) : null
        )}
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:gap-x-3 text-fg-subtle">
        <span>Attacks, from</span>
        {STEPS.map((s) => (
          <span key={s.from} className="flex items-center gap-1 tabular-nums sm:gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: shade(s.alpha) }} aria-hidden="true" />
            {s.label}
          </span>
        ))}
      </div>
    </figure>
  );
};

export default memo(WorldMap);
