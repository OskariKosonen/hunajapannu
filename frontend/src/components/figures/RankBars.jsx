import { memo } from "react";

/**
 * A short ranking: a name, a figure, and a thin bar for the difference between
 * them. For half a dozen rows that are a finding and not a table.
 *
 * <RankBars label="Usernames" rows={[{ key, name, value: 687360, figure: "35%", note: "…", lit }]} />
 *
 * @param {Array<{ key: string, name: React.ReactNode, value: number,
 *   figure: React.ReactNode, note?: React.ReactNode, lit?: boolean }>} rows
 */
const RankBars = ({ rows, label, className = "" }) => {
  const most = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul aria-label={label} className={className}>
      {rows.map((r) => (
        <li key={r.key} className="border-t border-line py-3 first:border-t-0">
          <div className="flex justify-between gap-5">
            <span className="min-w-0 [overflow-wrap:anywhere]">{r.name}</span>
            <span className="shrink-0 tabular-nums text-fg-muted">{r.figure}</span>
          </div>
          {r.note && <p className="text-sm tabular-nums text-fg-subtle">{r.note}</p>}
          <div className={`mt-2 h-[3px] min-w-[3px] ${r.lit ? "bg-honey" : "bg-data"}`} style={{ width: `${(r.value / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
};

export default memo(RankBars);
