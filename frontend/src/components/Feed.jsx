import { memo, useMemo } from "react";
import IpLink from "./ui/IpLink";
import { EmptyState, ErrorNotice, Skeleton } from "./ui/states";
import { groupFeed } from "../lib/feed";
import { PAGE_SIZE } from "../lib/api";
import { countryFlag, countryName, formatEventTime, formatTimestamp } from "../lib/format";
import { networkName } from "../lib/networks";

/**
 * Who has been here in the newest events, one entry an attacker, however many
 * rows of the log one busy bot fills.
 *
 * @param {{ rows, loading, error, refetch }} api  useApi() of /latest
 * @param {number} [limit]  Attackers to show.
 */
const Feed = ({ api, limit = 3 }) => {
  const { groups, window } = useMemo(() => groupFeed(api.rows, { limit: PAGE_SIZE.EVENTS }), [api.rows]);

  if (groups.length === 0) {
    if (api.error) return <ErrorNotice onRetry={api.refetch}>Could not load the newest events: {api.error}</ErrorNotice>;
    if (api.loading) return <Skeleton rows={3} rowClassName="h-[144px] nav:h-[118px]" />;
    return <EmptyState title="No events yet." hint="The first usually comes within minutes." />;
  }
  return (
    // Held at three entries: how many there are changes with every refresh.
    <div className="min-h-[27rem] nav:min-h-[22rem]">
      <ol className="divide-y divide-line">
        {groups.slice(0, limit).map((g) => (
          <li key={g.key} className="grid grid-cols-[4.6rem_minmax(0,1fr)] gap-x-4 py-4 first:pt-0">
            <span className="text-sm leading-[25px] tabular-nums text-fg-subtle" title={formatTimestamp(g.lastAt)}>
              {formatEventTime(g.lastAt)}
            </span>
            <div className="min-w-0">
              <p>
                <span aria-hidden="true">{countryFlag(g.country_iso)}</span> <IpLink ip={g.ip} className="inline-block" />{" "}
                <span className="text-fg-muted">{[g.city, countryName(g.country_iso), networkName(g.org)].filter(Boolean).join(", ")}</span>
              </p>
              <p className="text-fg-muted">{g.sentence}</p>
              {g.lastCommand ? (
                <p className="mono truncate text-sm text-fg-subtle" title={g.lastCommand.command}>
                  {g.lastCommand.command}
                </p>
              ) : (
                g.login && (
                  <p className="mono truncate text-sm text-fg-subtle">
                    {g.login.username || "(no username)"} / {g.login.password || "(no password)"}
                  </p>
                )
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-sm tabular-nums text-fg-subtle">
        {window.text} {groups.length > limit && `From ${groups.length} addresses.`}
      </p>
    </div>
  );
};

export default memo(Feed);
