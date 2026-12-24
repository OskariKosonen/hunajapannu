import { memo, useMemo, useState } from "react";
import Readout from "../ui/Readout";
import { VERDICTS, fileKind } from "../../lib/fileKind";
import { fileVerdict, verdictText } from "../../lib/files";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * Every captured file as one square, in the month it was caught. Columns of
 * squares on a wide screen; on a phone the months run down the page and the
 * squares across it.
 *
 * <FileSquares files={api.rows} active="notFound" selected={sha} onSelect={(row) => …}>
 *   Each square is one file, in the month it was caught.
 * </FileSquares>
 *
 * @param {Array<object>} files      /files rows, all of them (limit=1000).
 * @param {string} [active]          A verdict id from lib/fileKind.js, drawn in honey.
 * @param {string} [selected]        One file's sha256, likewise.
 * @param {Set<string>} [lit]        The files a search or a filter left, by sha256. Wins over both.
 * @param {function} [onSelect]      (row) => void, on a click.
 * @param {React.ReactNode} children What the line underneath says at rest.
 */
const ORDER = VERDICTS.map((v) => v.id);

const LOOK = {
  malicious: "bg-data",
  suspicious: "bg-data-2",
  clean: "shadow-[inset_0_0_0_1.5px_rgb(var(--data))]",
  notFound: "bg-fg",
  pending: "shadow-[inset_0_0_0_1.5px_rgb(var(--line-strong))]",
};

/** The square a verdict is drawn with, for a key or a legend. */
export const VerdictSquare = ({ verdict, lit = false, className = "" }) => (
  <i aria-hidden="true" className={cx("block h-3 w-3 shrink-0", lit ? "bg-honey" : LOOK[verdict], className)} />
);

const monthOf = (row) => String(row.first_seen ?? "").slice(0, 7);
const monthName = (month, options) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", month: "short", ...options });
const dayName = (row) =>
  new Date(row.first_seen).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** Every month between the first and the last, also those that caught nothing. */
function monthsBetween(first, last) {
  const months = [];
  let [y, m] = first.split("-").map(Number);
  for (let i = 0; i < 240; i++) {
    const month = `${y}-${String(m).padStart(2, "0")}`;
    months.push(month);
    if (month >= last) break;
    m += 1;
    if (m > 12) [y, m] = [y + 1, 1];
  }
  return months;
}

const FileSquares = ({ files, active, selected, lit, onSelect, children }) => {
  const [hovered, setHovered] = useState(null);
  const months = useMemo(() => {
    const dated = files.filter((f) => /^\d{4}-\d{2}$/.test(monthOf(f)));
    if (dated.length === 0) return [];
    const keys = dated.map(monthOf).sort();
    const byMonth = new Map();
    for (const f of dated) byMonth.set(monthOf(f), [...(byMonth.get(monthOf(f)) ?? []), f]);
    return monthsBetween(keys[0], keys.at(-1)).map((month) => ({
      month,
      rows: (byMonth.get(month) ?? [])
        .map((row) => ({ row, verdict: fileVerdict(row) }))
        .sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)),
    }));
  }, [files]);
  const bySha = useMemo(() => new Map(files.map((f) => [f.sha256, f])), [files]);
  const shown = bySha.get(hovered) ?? bySha.get(selected);
  const busiest = months.reduce((a, b) => (b.rows.length > (a?.rows.length ?? 0) ? b : a), null);
  // One listener for all of them.
  const shaAt = (e) => e.target.dataset?.sha ?? null;

  return (
    <div>
      <div
        role="img"
        aria-label={
          busiest
            ? `${formatNumber(files.length)} files by the month they were caught. The most, ${busiest.rows.length}, in ${monthName(busiest.month, { month: "long", year: "numeric" })}.`
            : "Files by the month they were caught."
        }
        className="grid min-h-[25rem] content-end gap-y-2 lg:grid-cols-[repeat(var(--months),minmax(0,1fr))] lg:items-end lg:gap-x-2.5"
        style={{ "--months": months.length || 1 }}
        onPointerOver={(e) => setHovered(shaAt(e))}
        onPointerLeave={() => setHovered(null)}
        onClick={(e) => {
          const row = bySha.get(shaAt(e));
          if (row) onSelect?.(row);
        }}
      >
        {months.map(({ month, rows }, i) => (
          <div key={month} className="grid grid-cols-[62px_minmax(0,1fr)] lg:block">
            <div className="order-2 flex flex-wrap content-start gap-[3px] lg:flex-wrap-reverse">
              {rows.map(({ row, verdict }) => {
                const honey = lit ? lit.has(row.sha256) : row.sha256 === selected || (!selected && verdict === active);
                return (
                  <i
                    key={row.sha256}
                    data-sha={row.sha256}
                    className={cx(
                      "block h-[11px] w-[11px] shrink-0 transition-colors duration-100",
                      // Five to a row however narrow the month, or one busy
                      // month grows into a tower.
                      "lg:aspect-square lg:h-auto lg:w-[calc((100%_-_12.1px)/5)] lg:max-w-4",
                      onSelect && "cursor-pointer",
                      honey || hovered === row.sha256 ? "bg-honey" : LOOK[verdict]
                    )}
                  />
                );
              })}
            </div>
            <div className="order-1 whitespace-nowrap text-2xs leading-[13px] text-fg-muted lg:mt-3 lg:border-t lg:border-line lg:pt-2 lg:leading-[19px] lg:text-fg-subtle">
              {monthName(month)}
              {(i === 0 || month.endsWith("-01")) && ` ${month.slice(0, 4)}`}
              <span className="hidden tabular-nums text-fg-muted lg:block">{rows.length}</span>
            </div>
          </div>
        ))}
      </div>
      <Readout>
        {shown ? (
          <>
            <strong>{dayName(shown)}</strong>
            {fileKind(shown)}. {verdictText(shown)} <span className="mono">{shown.sha256.slice(0, 12)}…</span>
          </>
        ) : (
          children
        )}
      </Readout>
    </div>
  );
};

export default memo(FileSquares);
