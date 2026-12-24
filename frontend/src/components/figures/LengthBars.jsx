import { memo, useState } from "react";
import Readout from "../ui/Readout";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * Guesses by the length of the password. The most common length is honey until
 * another is pointed at.
 *
 * @param {Array<{ length: number, attempts: number }>} lengths  /creds/anatomy;
 *   its 20 means "20 or longer".
 * @param {number} attempts  All of them.
 */
const LONGEST = 20;
const HEIGHT = 200;
const TICKS = new Set([1, 4, 8, 12, 16, 20]);
const name = (length) => (length >= LONGEST ? `${LONGEST} or more characters` : `${length} ${length === 1 ? "character" : "characters"}`);

const LengthBars = ({ lengths = [], attempts }) => {
  const [hovered, setHovered] = useState(null);
  if (!lengths.length || !attempts) return <div style={{ height: HEIGHT + 86 }} />;

  const counts = new Map(lengths.map((l) => [l.length, Number(l.attempts) || 0]));
  const first = counts.get(0) ? 0 : 1;
  const bars = Array.from({ length: LONGEST - first + 1 }, (_, i) => ({ length: i + first, count: counts.get(i + first) ?? 0 }));
  const top = bars.reduce((a, b) => (b.count > a.count ? b : a));
  const at = bars.find((b) => b.length === hovered) ?? top;

  return (
    <div>
      <div
        role="img"
        aria-label={`Guesses by password length. The most, ${formatNumber(top.count)}, have ${name(top.length)}.`}
        className="flex gap-[3px] sm:gap-1.5"
        onPointerLeave={() => setHovered(null)}
      >
        {bars.map((b) => (
          <div key={b.length} className="min-w-0 flex-1" onPointerEnter={() => setHovered(b.length)} onPointerDown={() => setHovered(b.length)}>
            <div className="flex items-end border-b border-line-strong" style={{ height: HEIGHT }}>
              <div className={cx("min-h-0.5 w-full", b === at ? "bg-honey" : "bg-data")} style={{ height: `${(b.count / top.count) * 100}%` }} />
            </div>
            <p className="mt-2 h-[18px] whitespace-nowrap text-center text-2xs tabular-nums text-fg-subtle">
              {TICKS.has(b.length) && (b.length === LONGEST ? `${LONGEST}+` : b.length)}
            </p>
          </div>
        ))}
      </div>
      <Readout>
        <strong>{name(at.length)}</strong>
        {formatNumber(at.count)} guesses, {((at.count / attempts) * 100).toFixed(1)}% of all.
      </Readout>
    </div>
  );
};

export default memo(LengthBars);
