import { memo, useMemo } from "react";
import DataTable from "./ui/DataTable";
import ListSpace from "./ui/ListSpace";
import Section from "./ui/Section";
import { clientHeading, fingerprintHeading } from "../lib/answers";
import { formatNumber } from "../lib/format";
import { fingerprintNote, shareOf } from "../lib/origins";
import { plural, textOf } from "../lib/parts";
import { groupClients } from "../lib/sshClients";

/**
 * What connects, rather than from where.
 *
 * Addresses rotate; client software does not. The banner names the software,
 * and the fingerprint (HASSH, a hash of the key-exchange offer) pins down the
 * exact build, so one fingerprint from hundreds of addresses is one tool run
 * from hundreds of machines.
 */
const FINGERPRINTS = 8; // as many as the API sends
const FAMILIES = 6;
const ROW = "h-[75px] md:h-[71px]";

const nameOf = (version) => version?.replace(/^SSH-2\.0-/, "") || "no name given";

const FINGERPRINT_COLUMNS = [
  {
    key: "client",
    header: "Calls itself, with its fingerprint",
    phone: "title",
    render: (h) => (
      <>
        <span className="mono block truncate" title={h.client_version ?? undefined}>
          {nameOf(h.client_version)}
        </span>
        <span className="mono block truncate text-sm text-fg-subtle" title={`HASSH ${h.hassh}`}>
          {h.hassh}
        </span>
      </>
    ),
  },
  {
    key: "ips",
    header: "Addresses",
    align: "right",
    width: "6.5rem",
    phone: "aside",
    render: (h) => formatNumber(h.ips),
    phoneRender: (h) => <span className="text-fg">{plural(h.ips, "address", "addresses")}</span>,
  },
  {
    key: "countries",
    header: "Countries",
    align: "right",
    width: "6rem",
    phone: "aside",
    className: "text-fg-muted",
    render: (h) => formatNumber(h.countries),
    phoneRender: (h) => plural(h.countries, "country", "countries"),
  },
];

const familyColumns = (versioned) => [
  {
    key: "family",
    header: "Software",
    phone: "title",
    render: (f) => (
      <>
        <span className="block">{f.label}</span>
        <span className="block text-sm text-fg-subtle">{f.note}</span>
      </>
    ),
  },
  { key: "visits", header: "Visits", align: "right", width: "6.5rem", phone: "aside", render: (f) => formatNumber(f.sessions) },
  {
    key: "share",
    header: "Share",
    align: "right",
    width: "5.5rem",
    phone: "aside",
    className: "text-fg-muted",
    render: (f) => shareOf(f.sessions, versioned),
  },
];

const SshClients = ({ api }) => {
  const data = api.raw;
  const families = useMemo(() => {
    if (!data?.versions?.length) return [];
    const all = groupClients(data.versions, data.versioned);
    const named = all.filter((f) => f.id !== "other").slice(0, FAMILIES - 1);
    const rest = all.filter((f) => !named.includes(f)).reduce((s, f) => s + f.sessions, 0);
    return rest > 0 ? [...named, { id: "other", label: "Other", note: "everything else", sessions: rest }] : named;
  }, [data]);
  const columns = useMemo(() => familyColumns(data?.versioned), [data?.versioned]);

  const prints = fingerprintHeading(data);
  const names = clientHeading(data);
  const waiting = api.loading && !data;
  const shared = {
    error: api.error,
    errorLabel: "Could not load the SSH clients",
    onRetry: api.refetch,
    emptyTitle: "No clients in the past days.",
    className: "mt-6",
  };
  return (
    <div className="grid grid-cols-1 gap-x-[clamp(48px,7vw,112px)] nav:grid-cols-2">
      <Section
        id="tools"
        title={textOf(prints.parts)}
        minLines={[2, 2]}
        lede={
          <span className="block min-h-[7.5em] md:min-h-[6em]">{fingerprintNote(data)}</span>
        }
      >
        {waiting ? (
          <ListSpace rows={FINGERPRINTS} rowClassName={ROW} className="mt-6" />
        ) : (
          <DataTable label="SSH fingerprints" columns={FINGERPRINT_COLUMNS} rows={(data?.hassh ?? []).slice(0, FINGERPRINTS)} rowKey={(h) => h.hassh} {...shared} />
        )}
      </Section>
      <Section
        id="software"
        title={textOf(names.parts)}
        minLines={[3, 3]}
        lede={
          // Side by side this heading is a line longer than the other, and its
          // text two lines shorter. The tables start level.
          <span className="block min-h-[3em] nav:min-h-[3.52em]">{names.detail || "A client says what it is when it connects."}</span>
        }
      >
        {waiting ? (
          <ListSpace rows={FAMILIES} rowClassName={ROW} className="mt-6" />
        ) : (
          <DataTable label="SSH software" columns={columns} rows={families} rowKey={(f) => f.id} {...shared} />
        )}
      </Section>
    </div>
  );
};

export default memo(SshClients);
