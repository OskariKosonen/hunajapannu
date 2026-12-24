import { memo, useState } from "react";
import Readout from "../ui/Readout";
import { useMeasuredWidth } from "../../hooks/useMeasuredWidth";
import { commandText } from "../../lib/commandText";
import { describeCommand } from "../../lib/explain";
import { formatNumber } from "../../lib/format";
import { goTo } from "../../lib/nav";
import { pageParams } from "../../lib/pages";
import { cx } from "../../lib/cx";

/**
 * Every time one of the most common commands was run, as one strip across the
 * window, cut by command. The ones the page is talking about are honey: those
 * that only ask about the machine, or, with a technique chosen, those that use
 * it.
 *
 * <CommandStrip rows={api.rows} lit={(row) => …}>What it says at rest.</CommandStrip>
 *
 * A picture to a screen reader: the table on the same page holds the commands,
 * the figures and the links.
 */
const CHAR = 7.9;

const CommandStrip = ({ rows, lit, children }) => {
  const [ref, width] = useMeasuredWidth(1280);
  const [hovered, setHovered] = useState(null);
  const height = width < 768 ? 104 : 168;
  const runs = rows.reduce((s, r) => s + Number(r.total), 0);
  const honey = runs ? rows.filter(lit).reduce((s, r) => s + Number(r.total), 0) / runs : 0;
  const shown = rows.find((r) => r.command === hovered);

  return (
    <div>
      <div
        ref={ref}
        className="bleed"
        role="img"
        aria-label={runs ? `The ${rows.length} most common commands by how often they were run. The marked ones are ${Math.round(honey * 100)}% of it.` : "The most common commands."}
      >
        <div className="flex gap-0.5" style={{ height }} onPointerLeave={() => setHovered(null)}>
          {rows.map((r, i) => {
            const share = Number(r.total) / runs;
            const w = share * width - 2;
            const on = lit(r);
            const text = commandText(r.command);
            // The first is wide enough for a sentence; the next for the command
            // alone, standing on its side.
            const down = !(w > 240) && w >= 23 && text.length * CHAR + 24 <= height;
            return (
              <div
                key={r.command}
                onPointerEnter={() => setHovered(r.command)}
                onClick={() => goTo(pageParams("inside", { cmd: r.command.slice(0, 200) }), "commands")}
                style={{ flex: `${share} 1 0%` }}
                className={cx(
                  "relative min-w-px cursor-pointer overflow-hidden text-canvas transition-colors duration-100",
                  on ? "bg-honey" : hovered === r.command ? "bg-accent" : "bg-data"
                )}
              >
                {w > 240 && (
                  <span className={cx("block pr-4 pt-3", i === 0 ? "bleed-start" : "pl-3")}>
                    <span className="line-clamp-2 max-w-[30em] text-sm font-medium md:text-base md:font-medium">{describeCommand(r.command) ?? text}</span>
                    <span className="mono mt-1 block truncate text-2xs md:text-sm">{text}</span>
                  </span>
                )}
                {down && <span className="mono absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap text-2xs [writing-mode:vertical-rl]">{text}</span>}
              </div>
            );
          })}
        </div>
      </div>
      <Readout className="max-md:!min-h-[69px]">
        {shown ? (
          <>
            <strong>{describeCommand(shown.command) ?? commandText(shown.command).slice(0, 80)}</strong>
            {formatNumber(shown.total)} times from {formatNumber(shown.unique_ips)} addresses, {((Number(shown.total) / runs) * 100).toFixed(1)}% of
            these.
          </>
        ) : (
          children
        )}
      </Readout>
    </div>
  );
};

export default memo(CommandStrip);
