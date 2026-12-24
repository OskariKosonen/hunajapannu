import { memo } from "react";
import DataTable from "./ui/DataTable";
import RankBars from "./figures/RankBars";
import { ErrorNotice, Skeleton } from "./ui/states";
import { usePick, usePickFact } from "../hooks/usePick";
import { formatNumber } from "../lib/format";
import { plural } from "../lib/parts";

/**
 * Attempts to use the machine as a relay (SSH direct-tcpip): the attacker asks
 * the server to open a connection somewhere else on their behalf. Cowrie
 * refuses, but where they wanted to go says what the machine was wanted for,
 * which is a kind of abuse the commands never show.
 */
const PORTS = {
  25: "Sending email",
  465: "Sending email",
  587: "Sending email",
  110: "Reading email",
  143: "Reading email",
  993: "Reading email",
  995: "Reading email",
  80: "Web pages",
  443: "Web pages, encrypted",
  8080: "Web proxies",
  8443: "Web pages, encrypted",
  53: "Looking up names (DNS)",
  22: "Logging in elsewhere (SSH)",
  23: "Logging in elsewhere (Telnet)",
  3389: "Remote desktops",
  1080: "Other relays (SOCKS)",
  3306: "Databases (MySQL)",
  5432: "Databases (PostgreSQL)",
  6379: "Databases (Redis)",
  6667: "Chat (IRC)",
};

const HOSTS = [
  {
    key: "dst_host",
    header: "Where to",
    phone: "title",
    mono: true,
    render: (h) => (
      <>
        {h.dst_host}
        <span className="text-fg-subtle"> :{h.dst_port ?? "?"}</span>
      </>
    ),
  },
  { key: "requests", header: "Requests", align: "right", width: "22%", phone: "aside", className: "text-fg", render: (h) => formatNumber(h.requests) },
  {
    key: "sources",
    header: "Addresses",
    align: "right",
    width: "20%",
    phone: "line",
    className: "text-fg-muted",
    render: (h) => formatNumber(h.sources),
    phoneRender: (h) => `from ${plural(h.sources, "address", "addresses")}`,
  },
];

const HOSTS_SHOWN = 8;

const RelayAttempts = ({ api }) => {
  const data = api.raw;
  const { pick } = usePick();
  const lit = (h) => pick?.kind === "host" && h.dst_host === pick.value;
  const followed = data?.hosts.find(lit);
  usePickFact("relay", followed ? `${plural(followed.requests, "request")} to be connected to it.` : "");

  if (!data) {
    return api.error ? (
      <ErrorNotice onRetry={api.refetch} className="mt-7">
        Could not load the relay attempts: {api.error}
      </ErrorNotice>
    ) : (
      <Skeleton rows={8} rowClassName="h-[76px]" className="mt-7" />
    );
  }
  if (!data.requests) return null; // The heading has said so.

  return (
    <div className="mt-7 grid gap-x-[clamp(48px,7vw,112px)] gap-y-10 md:grid-cols-2">
      <RankBars
        label="Requests by what they were for"
        rows={data.ports.map((p) => ({
          key: String(p.dst_port),
          name: (
            <>
              {PORTS[p.dst_port] ?? "Something else"} <span className="whitespace-nowrap text-2xs text-fg-subtle">port {p.dst_port ?? "?"}</span>
            </>
          ),
          value: Number(p.requests),
          figure: formatNumber(p.requests),
          note: `from ${plural(p.sources, "address", "addresses")}`,
        }))}
      />
      {data.hosts.length > 0 && (
        <div className="self-start">
          <h3 className="mb-1 text-sm text-fg-subtle md:hidden">Where to, and how many requests</h3>
          <DataTable label="Most requested destinations" columns={HOSTS} rows={data.hosts.slice(0, HOSTS_SHOWN)} rowKey={(h) => `${h.dst_host}:${h.dst_port}`} isPicked={lit} />
        </div>
      )}
    </div>
  );
};

export default memo(RelayAttempts);
