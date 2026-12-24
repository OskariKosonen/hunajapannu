import { memo, useState } from "react";
import Button from "./ui/Button";
import DataTable from "./ui/DataTable";
import OutLink from "./ui/OutLink";
import { formatNumber } from "../lib/format";

/**
 * The public API, every endpoint as an address that works: open it to see the
 * answer, or copy it as a curl command.
 */

const BASE = "/api/public/cowrie";

/** Every public endpoint, with the query that shows it off best. */
const ENDPOINTS = [
  { path: "/summary", what: "Totals since the start and for the past 24 hours." },
  { path: "/latest?limit=20", what: "The newest events, up to 200." },
  { path: "/history", what: "One entry per day since the start, gaps marked." },
  { path: "/commands?limit=50&tag=T1105", what: "Commands by how often they were run, by technique or search." },
  { path: "/files?limit=50", what: "Captured files with VirusTotal results." },
  { path: "/ips/158.51.96.38", what: "Everything recorded about one address." },
  { path: "/iocs?type=ips&hours=24&format=txt&defang=1", what: "Indicators as JSON, CSV or text." },
  { path: "/events-per-hour?hours=24", what: "Hourly event counts." },
  {
    path: "/commands/lookup?sha256=f25297859cf0a70af5c053a5464a5fa647a35ceee1d91397331903846d79ffc1",
    what: "How often one command was run, by its SHA-256.",
  },
  { path: "/creds?limit=50", what: "Usernames and passwords, by attempts." },
  { path: "/creds/anatomy", what: "Every attempt by password shape and length." },
  { path: "/top-countries?limit=50", what: "Events by source country." },
  { path: "/top-asn?limit=50", what: "Events by source network." },
  { path: "/origins/concentration", what: "How few networks send most of the events." },
  { path: "/payload-hosts?limit=25", what: "Servers that commands download from." },
  { path: "/sessions/featured", what: "The replayed session, with its events." },
  { path: "/peers?limit=100", what: "Botnet peers from captured peer lists." },
  { path: "/probes?limit=50", what: "Commands that probe for a honeypot." },
  { path: "/clients?days=30", what: "SSH client banners and HASSH fingerprints." },
  { path: "/tunnels?days=30", what: "Attempts to relay traffic through the honeypot." },
  { path: "/mitre", what: "The ATT&CK technique catalogue used for tagging." },
  { path: "/passwords/range/8d9", what: "Password hashes sharing a 3-char SHA-256 prefix." },
  { path: "/status", what: "Health of the sensor, the delivery and the server." },
];

// The first few answer "what is there"; the rest are a reference.
const FIRST = 7;

const CopyCurl = ({ path }) => {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(`curl 'https://hunajapannu.fi${BASE}${path}'`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the address is still on screen to copy */
    }
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={`Copy curl command for ${path}`}
      className="link -my-2.5 inline-flex min-h-11 items-center nav:-my-1 nav:min-h-8"
    >
      <span className="grid text-right">
        <span className={`[grid-area:1/1] ${copied ? "invisible" : ""}`}>Copy curl</span>
        <span aria-hidden="true" className={`[grid-area:1/1] ${copied ? "text-honey" : "invisible"}`}>
          Copied
        </span>
      </span>
    </button>
  );
};

const COLUMNS = [
  {
    key: "path",
    header: "Endpoint",
    width: "54%",
    phone: "title",
    render: (e) => (
      <OutLink href={`${BASE}${e.path}`} className="mono -my-0.5 inline-block py-0.5 text-sm [overflow-wrap:anywhere]">
        {e.path}
      </OutLink>
    ),
  },
  { key: "what", header: "Answers with", className: "text-fg-muted" },
  { key: "copy", header: <span className="sr-only">Copy</span>, width: "6.5rem", align: "right", nowrap: true, phone: "aside", render: (e) => <CopyCurl path={e.path} /> },
];

const ApiReference = () => {
  const [all, setAll] = useState(false);
  const rest = ENDPOINTS.length - FIRST;
  return (
    <>
      <p className="mb-5 mt-1.5 max-w-[40em] text-fg-muted">
        Every figure on this site comes from it. The answers are JSON, the number of requests is limited, and each link
        works as it stands. They all begin with{" "}
        <code className="mono text-fg [overflow-wrap:anywhere]">hunajapannu.fi{BASE}</code>.
      </p>
      <DataTable label="Public API" columns={COLUMNS} rows={all ? ENDPOINTS : ENDPOINTS.slice(0, FIRST)} rowKey={(e) => e.path} />
      <Button className="mt-5" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? "Show fewer" : `Show the other ${formatNumber(rest)}`}
      </Button>
    </>
  );
};

export default memo(ApiReference);
