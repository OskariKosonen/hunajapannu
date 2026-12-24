import { memo, useMemo } from "react";
import DataTable from "./ui/DataTable";
import SegmentedControl from "./ui/SegmentedControl";
import ListFooter from "./ui/ListFooter";
import IpLink from "./ui/IpLink";
import { useShowMore } from "../hooks/useShowMore";
import { useUrlState } from "../hooks/useUrlState";
import { eventKind } from "../lib/visits";
import { opening } from "../lib/nav";
import { attackerParams } from "../lib/pages";
import { networkName } from "../lib/networks";
import { countryFlag, formatEventTime, formatNumber, formatTimestamp, placeLabel } from "../lib/format";

/**
 * The newest events one by one, for whoever wants to see the log and not what
 * it adds up to. Under the grouped feed on the front page, once asked for.
 *
 * A row's time opens the visit it belongs to, its address the attacker.
 *
 * @param {{ rows, loading, error, refetch }} api  useApi() of /latest
 */
const KINDS = [
  { value: "all", label: "All" },
  { value: "login", label: "Logins" },
  { value: "command", label: "Commands" },
];

const What = ({ event }) => {
  const kind = eventKind(event);
  if (kind === "login") {
    return (
      <span className="mono">
        {event.username || "(no username)"} / {event.password || "(no password)"}
      </span>
    );
  }
  if (kind === "connection") return <span className="text-fg-subtle">Connected on port {event.dest_port ?? 22}</span>;
  return (
    <span className="mono line-clamp-2 [overflow-wrap:anywhere]" title={event.command}>
      {event.command}
    </span>
  );
};

const COLUMNS = [
  {
    key: "time",
    header: "Time",
    width: "9.5rem",
    nowrap: true,
    opens: true,
    phone: "aside",
    className: "text-fg-muted",
    render: (e) => <span title={formatTimestamp(e.timestamp)}>{formatEventTime(e.timestamp)}</span>,
  },
  {
    key: "source",
    header: "From",
    width: "14rem",
    phone: "title",
    render: (e) => (
      <>
        <IpLink ip={e.src_ip} />
        <span className="block truncate text-fg-subtle">
          <span aria-hidden="true">{countryFlag(e.country_iso)}</span> {placeLabel(e)}
        </span>
      </>
    ),
  },
  {
    key: "network",
    header: "Network",
    width: "15rem",
    phone: "hide",
    className: "truncate text-fg-muted",
    render: (e) => networkName(e.org) ?? "Unknown",
  },
  { key: "what", header: "What happened", phone: "line", className: "text-fg", render: (e) => <What event={e} /> },
];

const openVisit = (e) =>
  e.session_id ? opening(attackerParams({ ip: e.src_ip, session: e.session_id }), { label: `Visit from ${e.src_ip} at ${formatEventTime(e.timestamp)}` }) : null;

const EventList = ({ api }) => {
  const [kind, setKind] = useUrlState("kind", "all");
  const rows = useMemo(() => (kind === "all" ? api.rows : api.rows.filter((e) => eventKind(e) === kind)), [api.rows, kind]);
  const page = useShowMore(rows, { name: "events", resetKey: kind, searchable: false });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
        <SegmentedControl label="Kind of event" options={KINDS} value={kind} onChange={setKind} />
        <p className="text-sm tabular-nums text-fg-subtle">
          The newest {formatNumber(api.rows.length)}, updated every two minutes.
        </p>
      </div>
      <DataTable
        label="Newest events"
        columns={COLUMNS}
        rows={page.shown}
        rowKey={(e, i) => `${e.timestamp}-${e.session_id ?? e.src_ip}-${i}`}
        loading={api.loading}
        error={api.error}
        onRetry={api.refetch}
        emptyTitle={kind === "all" ? "No events yet." : "None of the newest events are of this kind."}
        open={openVisit}
        skeletonRows={25}
        skeletonRowClass="h-[72px]"
        className="mt-2"
      />
      {page.footer && <ListFooter {...page.footer} />}
    </div>
  );
};

export default memo(EventList);
