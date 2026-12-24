import { memo } from "react";
import PageLink from "../ui/PageLink";
import { ErrorNotice, Skeleton } from "../ui/states";
import { useApi, buildUrl } from "../../hooks/useApi";
import { API, PAGE_SIZE } from "../../lib/api";
import { describeCommand } from "../../lib/explain";
import { formatNumber } from "../../lib/format";

/** The commands run most, by what they do first and how they are written second. */
const CommandRanks = () => {
  const api = useApi(buildUrl(API.COMMANDS, { limit: PAGE_SIZE.ANSWER_COMMANDS }));
  const rows = api.rows.slice(0, PAGE_SIZE.PREVIEW);
  if (rows.length === 0) {
    return api.error ? (
      <ErrorNotice onRetry={api.refetch}>Could not load the commands: {api.error}</ErrorNotice>
    ) : (
      <Skeleton rows={PAGE_SIZE.PREVIEW} rowClassName="h-[93px]" />
    );
  }
  const most = Math.max(...rows.map((r) => Number(r.total) || 0), 1);
  return (
    <ol className="min-h-[29rem]">
      {rows.map((r) => {
        const means = describeCommand(r.command);
        return (
          <li key={r.command} className="border-t border-line first:border-t-0">
            <PageLink to="inside" params={{ cmd: r.command.slice(0, 200) }} hash="commands" plain className="group block py-3">
              <span className="flex justify-between gap-5">
                <span className={means ? "" : "mono truncate"}>{means ?? r.command}</span>
                <span className="tabular-nums text-fg-muted">{formatNumber(r.total)}</span>
              </span>
              {means && <span className="mono block truncate text-sm text-fg-subtle">{r.command}</span>}
              <span className="mt-2 block h-[3px] min-w-[3px] bg-data group-hover:bg-honey" style={{ width: `${(Number(r.total) / most) * 100}%` }} />
            </PageLink>
          </li>
        );
      })}
    </ol>
  );
};

export default memo(CommandRanks);
