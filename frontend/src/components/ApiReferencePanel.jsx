import { memo, useState } from "react";
import Panel from "./ui/Panel";
import ListFooter from "./ui/ListFooter";
import { useShowMore } from "../hooks/useShowMore";
import { CheckIcon, CopyIcon, ExternalIcon } from "./ui/icons";

const BASE = "https://hunajapannu.fi";

/** Every public endpoint, with the query that shows it off best. */
const ENDPOINTS = [
  { path: "/api/public/cowrie/summary", what: "Headline figures: 24h and lifetime counts." },
  { path: "/api/public/cowrie/latest?limit=20", what: "Newest events, up to 200." },
  { path: "/api/public/cowrie/events-per-hour?hours=24", what: "Hourly event counts." },
  { path: "/api/public/cowrie/history", what: "One entry per day since the start, gaps marked." },
  { path: "/api/public/cowrie/commands?limit=50&tag=T1105", what: "Command leaderboard; search, tag filter." },
  {
    path: "/api/public/cowrie/commands/lookup?sha256=f25297859cf0a70af5c053a5464a5fa647a35ceee1d91397331903846d79ffc1",
    what: "How often one command was run, by its SHA-256.",
  },
  { path: "/api/public/cowrie/creds?limit=50", what: "Credential pairs tried, by attempts." },
  { path: "/api/public/cowrie/creds/anatomy", what: "Every attempt by password shape and length." },
  { path: "/api/public/cowrie/files?limit=50", what: "Captured samples with VirusTotal verdicts." },
  { path: "/api/public/cowrie/top-countries?limit=50", what: "Events by source country." },
  { path: "/api/public/cowrie/top-asn?limit=50", what: "Events by source network." },
  { path: "/api/public/cowrie/origins/concentration", what: "How few networks carry most of the traffic." },
  { path: "/api/public/cowrie/payload-hosts?limit=25", what: "Hosts serving second-stage payloads." },
  { path: "/api/public/cowrie/iocs?type=ips&hours=24&format=txt&defang=1", what: "Indicators as JSON, CSV or text." },
  { path: "/api/public/cowrie/sessions/featured", what: "The replayed session, with its events." },
  { path: "/api/public/cowrie/peers?limit=100", what: "Botnet peers from captured peer lists." },
  { path: "/api/public/cowrie/probes?limit=50", what: "Commands that probe for a honeypot." },
  { path: "/api/public/cowrie/clients?days=30", what: "SSH client banners and HASSH fingerprints." },
  { path: "/api/public/cowrie/tunnels?days=30", what: "Attempts to relay traffic through the box." },
  { path: "/api/public/cowrie/ips/158.51.96.38", what: "Everything recorded about one address." },
  { path: "/api/public/cowrie/mitre", what: "The ATT&CK technique catalogue used for tagging." },
  { path: "/api/public/cowrie/passwords/range/8d9", what: "Password hashes sharing a 3-char SHA-256 prefix." },
  { path: "/api/public/cowrie/status", what: "Health of the sensor, the delivery and the server." },
];

const Row = ({ path, what }) => {
  const [copied, setCopied] = useState(false);
  const curl = `curl '${BASE}${path}'`;
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(curl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the command is still on screen to select */
    }
  };
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 sm:px-5 hover:bg-surface-2/60">
      <div className="min-w-0 flex-1">
        <code className="block font-mono text-[0.8125rem] text-fg break-all">
          <span className="text-accent">GET </span>
          {path}
        </code>
        <div className="text-xs text-fg-subtle">{what}</div>
      </div>
      <button
        type="button"
        onClick={onCopy}
        title="Copy as curl"
        aria-label={`Copy curl command for ${path}`}
        className="rounded p-1.5 text-fg-subtle hover:bg-surface-3 hover:text-fg"
      >
        {copied ? <CheckIcon size={14} className="text-accent" /> : <CopyIcon size={14} />}
      </button>
      <a
        href={path}
        target="_blank"
        rel="noreferrer"
        title="Open"
        aria-label={`Open ${path}`}
        className="rounded p-1.5 text-fg-subtle hover:bg-surface-3 hover:text-fg"
      >
        <ExternalIcon size={14} />
      </a>
    </li>
  );
};

const ApiReferencePanel = () => {
  // The first few answer "what is there"; the rest are a reference.
  const page = useShowMore(ENDPOINTS, { step: 7, searchable: false });
  return (
  <Panel
    title="Public API"
    description="Everything on this site comes from these endpoints. JSON, no key, rate limited."
    footer={page.footer && <ListFooter {...page.footer} />}
    flush
  >
    <ul className="divide-y divide-line/70">
      {page.shown.map((e) => (
        <Row key={e.path} {...e} />
      ))}
    </ul>
  </Panel>
  );
};

export default memo(ApiReferencePanel);
