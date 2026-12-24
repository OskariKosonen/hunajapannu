import { memo } from "react";
import { MAP_STEPS, stepFor } from "../../lib/mapScale";
import { formatNumber } from "../../lib/format";

/**
 * What the shades of the map stand for, and how many countries have each. The
 * counts make it a figure of its own, for whoever cannot tell the shades apart.
 *
 * @param {Array<object>} countries  /top-countries, all of them
 */
const MapKey = ({ countries }) => (
  <div className="mt-3 text-2xs tabular-nums text-fg-subtle">
    <p className="text-sm text-fg-muted">Brighter means more events. Each shade is ten times the one before it.</p>
    <ul className="mt-3 grid grid-cols-3 gap-x-1 gap-y-4 sm:grid-cols-6">
      {MAP_STEPS.map((step) => {
        const n = countries.filter((c) => stepFor(c.total) === step).length;
        return (
          <li key={step.from}>
            <span className="mb-1.5 block h-2.5" style={{ background: step.color }} aria-hidden="true" />
            <span className="block text-fg-muted">
              {step.from === 1 ? "under 100" : (
                <>
                  {formatNumber(step.from)}
                  <span aria-hidden="true">+</span>
                  <span className="sr-only"> or more</span>
                </>
              )}
            </span>
            <span className="block min-h-[18px]">{countries.length > 0 && `${n} ${n === 1 ? "country" : "countries"}`}</span>
          </li>
        );
      })}
    </ul>
  </div>
);

export default memo(MapKey);
