import { memo } from "react";
import { useMeasuredWidth } from "../../hooks/useMeasuredWidth";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * Every machine on the worm's lists as one dot, the ones on the most lists
 * first. How many lists is in the size of the dot as well as in its colour.
 *
 * <PeerDots distribution={peers.distribution} />
 */
const BUCKETS = [
  { key: "core", label: "on 15 or more lists", size: 1, color: "rgb(var(--honey))", swatch: "h-3 w-3 bg-honey" },
  { key: "some", label: "on 5 to 14", size: 0.85, color: "rgb(var(--data))", swatch: "h-2.5 w-2.5 bg-data" },
  { key: "few", label: "on 2 to 4", size: 0.65, color: "rgb(var(--data))", swatch: "h-2 w-2 bg-data" },
  { key: "once", label: "on one only", size: 0.4, color: "rgb(var(--data))", swatch: "h-1.5 w-1.5 bg-data" },
];

// The room kept until the figures are here: about as many as there are.
const USUAL = 2200;

const PeerDots = ({ distribution }) => {
  const [ref, width] = useMeasuredWidth(1280);
  const pitch = width < 768 ? 7 : 10;
  const dot = pitch - 2;
  const across = Math.max(1, Math.floor((width + 2) / pitch));
  const counts = BUCKETS.map((b) => Number(distribution?.[b.key]) || 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const height = Math.ceil((total || USUAL) / across) * pitch;

  // One path per kind and not one element per dot: there are thousands.
  let i = 0;
  const paths = BUCKETS.map((b, n) => {
    const side = Math.round(dot * b.size * 10) / 10;
    const inset = (dot - side) / 2;
    let d = "";
    for (const end = i + counts[n]; i < end; i++) {
      d += `M${(i % across) * pitch + inset} ${Math.floor(i / across) * pitch + inset}h${side}v${side}h-${side}z`;
    }
    return d;
  });

  return (
    <figure className="mt-[clamp(24px,2.6vw,38px)]">
      <div ref={ref}>
        <svg
          width="100%"
          height={height}
          className="block"
          role="img"
          aria-label={
            total
              ? `${formatNumber(total)} machines: ${BUCKETS.map((b, n) => `${formatNumber(counts[n])} ${b.label}`).join(", ")}.`
              : "Machines by the number of lists they are on."
          }
        >
          {paths.map((d, n) => d && <path key={BUCKETS[n].key} d={d} fill={BUCKETS[n].color} />)}
        </svg>
      </div>
      <figcaption className="mt-4 flex min-h-[72px] flex-wrap content-start gap-x-7 gap-y-1 text-sm tabular-nums text-fg-muted sm:min-h-[24px]">
        {total > 0 && (
          <>
            <span className="w-full sm:w-auto">Each dot is a machine.</span>
            {BUCKETS.map((b, n) => (
              <span key={b.key} className="inline-flex items-center gap-2">
                <i className={cx("block shrink-0", b.swatch)} aria-hidden="true" />
                <span>
                  <span className="text-fg">{formatNumber(counts[n])}</span> {b.label}
                </span>
              </span>
            ))}
          </>
        )}
      </figcaption>
    </figure>
  );
};

export default memo(PeerDots);
