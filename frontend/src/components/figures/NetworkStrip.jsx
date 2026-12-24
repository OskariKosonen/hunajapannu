import { memo, useState } from "react";
import Readout from "../ui/Readout";
import PickLink from "../ui/PickLink";
import { usePick, usePickFact } from "../../hooks/usePick";
import { useMeasuredWidth } from "../../hooks/useMeasuredWidth";
import { pickKey } from "../../lib/picks";
import { networkName, shortNetworkName } from "../../lib/networks";
import { formatNumber } from "../../lib/format";
import { shareOf } from "../../lib/origins";
import { plural } from "../../lib/parts";
import { cx } from "../../lib/cx";

/**
 * Every event the honeypot has, as one strip across the window, cut by the
 * network it came from. The few that make up half of it are honey, each with
 * its name; the thousands on the right are a texture, because that is what
 * they amount to.
 *
 * <NetworkStrip concentration={api.raw} networks={topAsnApi.rows} />
 *
 * @param {object|null} concentration  /origins/concentration
 * @param {Array<object>} networks     /top-asn, largest first; twenty will do
 *
 * Once a network is being followed, it alone is honey. A picture to a screen
 * reader: the tables on Who attacks hold the same figures and the same picks.
 */
const CHAR = 7.8;

const fits = (name, width, height) => {
  if (!name) return null;
  if (name.length * CHAR + 24 <= width) return "across";
  return width >= 23 && name.length * CHAR + 24 <= height ? "down" : null;
};

const sent = (n) => `${plural(n.total, "event")} from ${plural(n.unique_ips, "address", "addresses")}`;

const NetworkStrip = ({ concentration, networks }) => {
  const { pick, isPicked, toggle } = usePick();
  const [ref, width] = useMeasuredWidth(1280);
  const [hovered, setHovered] = useState(null);

  const events = Number(concentration?.events) || 0;
  const count = Number(concentration?.networks) || 0;
  const half = concentration?.thresholds?.find((t) => t.share === 0.5)?.networks ?? 0;
  const height = width < 768 ? 122 : 168;

  const blocks = events ? networks.filter((n) => n.asn != null) : [];
  const leading = blocks.slice(0, half);
  // Half is only drawn as half when every network in it is here to draw.
  const complete = half > 0 && leading.length === half;
  const share = leading.reduce((s, n) => s + Number(n.total), 0) / events;
  const followed = pick?.kind === "asn" ? blocks.find((n) => n.asn === pick.value) : undefined;
  const shown = blocks.find((n) => n.asn === hovered) ?? followed;
  usePickFact(
    "strip",
    followed ? `${sent(followed)}.` : "",
    { label: followed ? networkName(followed.org) : undefined }
  );

  return (
    <div>
      <div
        ref={ref}
        className="bleed"
        role="img"
        aria-label={
          complete
            ? `Events by network. ${formatNumber(half)} of ${formatNumber(count)} networks caused half of them, ${networkName(blocks[0].org)} the most.`
            : "Events by network."
        }
      >
        <div className="flex gap-0.5" style={{ height }} onPointerLeave={() => setHovered(null)}>
          {blocks.map((n, i) => {
            const id = pickKey("asn", n.asn);
            const lit = followed ? isPicked(id) : i < half && complete;
            const w = (Number(n.total) / events) * width;
            const name = shortNetworkName(n.org);
            const how = lit || !followed ? (i < half ? fits(name, w - (i === 0 ? 0 : 2), height) : null) : null;
            return (
              <div
                key={n.asn}
                onPointerEnter={() => setHovered(n.asn)}
                onClick={() => toggle(id)}
                style={{ flex: `0 0 calc(${(Number(n.total) / events) * 100}% - 2px)` }}
                className={cx(
                  "relative cursor-pointer overflow-hidden transition-colors duration-100",
                  // Three pixels for the followed one, which may have a handful of events.
                  followed && lit ? "min-w-[3px]" : "min-w-px",
                  lit ? "bg-honey" : hovered === n.asn ? "bg-accent" : "bg-data"
                )}
              >
                {how && (
                  <span
                    className={cx(
                      "absolute top-3 whitespace-nowrap text-2xs font-medium text-canvas",
                      how === "down" && "left-1/2 -translate-x-1/2 [writing-mode:vertical-rl]",
                      how === "across" && i > 0 && "left-3",
                      // The first one starts at the window's edge; its name
                      // starts where the text of the page does.
                      how === "across" && i === 0 && "left-[min(max(var(--gutter),50cqw_-_42.5rem_+_var(--gutter)),100%_-_7rem)]"
                    )}
                  >
                    {name}
                  </span>
                )}
              </div>
            );
          })}
          {/* With the blocks and not before, or it is pushed aside by them. */}
          {blocks.length > 0 && (
            <div className="min-w-0 flex-1 bg-[repeating-linear-gradient(90deg,rgb(var(--data-2))_0_1px,transparent_1px_3px)]" />
          )}
        </div>
        <div className="mt-2.5 flex min-h-14 gap-0.5 md:min-h-[2.4rem] text-sm" aria-hidden="true">
          {complete && (
            <>
              <div className="bleed-start border-t-2 border-honey pt-2 text-fg" style={{ width: `${share * 100}%` }}>
                {formatNumber(half)} networks, half of all events
              </div>
              <div className="flex-1 border-t-2 border-line-strong pl-3 pt-2 text-fg-muted">
                the other {formatNumber(count - half)}
              </div>
            </>
          )}
        </div>
      </div>
      <Readout className="!mt-1">
        {shown ? (
          <>
            <strong>{networkName(shown.org)}</strong>
            {sent(shown)}, {shareOf(shown.total, events)} of
            those whose network is known.
          </>
        ) : blocks.length > 0 ? (
          <>
            The largest is <PickLink pick={pickKey("asn", blocks[0].asn)}>{networkName(blocks[0].org)}</PickLink>, with{" "}
            {sent(blocks[0])}.
          </>
        ) : null}
      </Readout>
    </div>
  );
};

export default memo(NetworkStrip);
