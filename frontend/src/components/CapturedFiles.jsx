import { memo } from "react";
import Section from "./ui/Section";
import DataTable from "./ui/DataTable";
import SearchInput from "./ui/SearchInput";
import ListFooter from "./ui/ListFooter";
import Clause from "./ui/Clause";
import OutLink from "./ui/OutLink";
import { ChevronDownIcon } from "./ui/icons";
import { useOpenRows } from "../hooks/useOpenRows";
import { useShowMore } from "../hooks/useShowMore";
import { oldFilesHeading } from "../lib/answers";
import { fileKind } from "../lib/fileKind";
import { fileVerdict, verdictText, verdictWords } from "../lib/files";
import { formatDay } from "../lib/history";
import { formatBytes, formatClock, formatLongDate, formatNumber } from "../lib/format";
import { cx } from "../lib/cx";

/**
 * Every captured file, one row each: what it is, in plain words, and what
 * VirusTotal made of it. A row unfolds to what the words were made from.
 */

const THIS_YEAR = ` ${new Date().getUTCFullYear()}`;
// UTC, like the months of the squares above. The year only when it is another.
const caughtOn = (row) => (row.first_seen ? formatDay(row.first_seen.slice(0, 10)).replace(THIS_YEAR, "") : "—");
const knownSince = (row) =>
  row.vt_first_submission_date
    ? new Date(row.vt_first_submission_date).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })
    : "";

const Verdict = ({ row, narrowed }) => {
  const { text, share } = verdictWords(row);
  return (
    <>
      {share !== null && (
        <span aria-hidden="true" className="mr-2.5 hidden h-[3px] w-[72px] bg-data-3 align-middle md:inline-block">
          <span className="block h-full bg-data" style={{ width: `${share * 100}%` }} />
        </span>
      )}
      <span
        className={cx(
          // The same honey as the squares that are lit until something is picked.
          fileVerdict(row) === "notFound" && !narrowed && "text-honey",
          ["clean", "pending"].includes(fileVerdict(row)) && "text-fg-muted"
        )}
      >
        {text}
      </span>
    </>
  );
};

const Fact = ({ label, className, children }) => (
  <div className={className}>
    <dt className="text-fg-subtle">{label}</dt>
    <dd className="text-fg-muted [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

const Details = ({ row }) => (
  <dl className="grid gap-x-10 gap-y-3 pb-3 pt-1.5 text-sm max-md:mt-2 md:grid-cols-2 md:pl-[8.5rem] nav:grid-cols-4">
    <Fact label="SHA-256" className="md:col-span-2">
      <span className="mono md:text-2xs">{row.sha256}</span>
    </Fact>
    <Fact label="What VirusTotal says" className="md:col-span-2">
      {verdictText(row)}
      {row.vt_suspicious > 0 && row.vt_malicious > 0 && ` ${formatNumber(row.vt_suspicious)} more call it suspicious.`}
      {row.vt_reputation ? ` Its users rate it ${formatNumber(row.vt_reputation)}.` : ""}
    </Fact>
    <Fact label="File type, unedited" className="md:col-span-2">
      {row.vt_magic ? <span className="mono">{row.vt_magic}</span> : "Not known. It comes from VirusTotal."}
    </Fact>
    <Fact label="Caught">
      {formatLongDate(row.first_seen)}, {formatClock(row.first_seen)}
    </Fact>
    <Fact label="Size">{row.size_bytes == null ? "Not recorded" : formatBytes(row.size_bytes)}</Fact>
  </dl>
);

const columnsFor = (narrowed, isOpen, toggle) => [
  { key: "first_seen", header: "Caught", width: "8.5rem", phone: "aside", nowrap: true, className: "text-fg-muted", render: caughtOn },
  {
    key: "kind",
    header: "What it is",
    phone: "title",
    render: (row) => (
      <button
        type="button"
        aria-expanded={isOpen(row)}
        onClick={() => toggle(row)}
        className="-my-1 inline-flex min-h-8 items-center gap-2 text-left hover:text-honey"
      >
        {fileKind(row)}
        <ChevronDownIcon size={15} className={cx("text-fg-subtle transition-transform", isOpen(row) && "rotate-180")} />
      </button>
    ),
  },
  {
    key: "sha256",
    header: "SHA-256",
    phone: "line",
    render: (row) =>
      row.sha256 ? (
        <OutLink href={`https://www.virustotal.com/gui/file/${row.sha256}`} title="Open on VirusTotal" className="mono inline-block py-0.5">
          {row.sha256.slice(0, 16)}…<span className="sr-only"> on VirusTotal</span>
        </OutLink>
      ) : (
        "—"
      ),
  },
  { key: "since", header: "On VirusTotal since", width: "20%", phone: "hide", className: "text-fg-muted", render: knownSince },
  { key: "verdict", header: "Flagged by", width: "25%", phone: "aside", className: "text-fg", render: (row) => <Verdict row={row} narrowed={narrowed} /> },
];

/**
 * @param {object} api        useApi() of every file.
 * @param {Array} rows        The ones the search and the verdict leave.
 * @param {boolean} partial   There are more files than the API gives at once.
 */
const CapturedFiles = ({ api, rows, loading, partial, total, search, onSearch, verdict }) => {
  const narrowed = Boolean(search || verdict);
  const page = useShowMore(rows, { name: "files", resetKey: `${search}|${verdict}`, total, searchable: partial });
  const open = useOpenRows("files-open");
  // Whoever asked for one file wants to know about it.
  const isOpen = (row) => open.isOpen(row.sha256, rows.length === 1 && Boolean(search));
  const toggle = (row) => open.toggle(row.sha256, isOpen(row));
  const all = formatNumber(api.total);

  return (
    <Section tight id="files" title={oldFilesHeading(api.raw).text}>
      <div className="mt-7 flex flex-wrap items-center gap-x-6">
        <SearchInput
          value={search}
          onChange={onSearch}
          placeholder="Hash or file type"
          resultLabel={api.raw ? (narrowed ? `${formatNumber(total)} of ${all} files` : `${all} files, newest first`) : null}
          className="grow"
        />
        {narrowed && (
          <Clause set={{ file: null, verdict: null }} className="inline-flex min-h-11 items-center text-sm">
            Show all files
          </Clause>
        )}
      </div>
      <DataTable
        label="Captured files"
        className="mt-3"
        columns={columnsFor(narrowed, isOpen, toggle)}
        rows={page.shown}
        rowKey={(row, i) => row.sha256 || i}
        loading={loading}
        error={api.error}
        errorLabel="Could not load the files"
        onRetry={api.refetch}
        emptyTitle={narrowed ? "No file matches that." : "No files have been caught yet."}
        open={(row) => ({ onClick: () => toggle(row) })}
        renderDetail={(row) => (isOpen(row) ? <Details row={row} /> : null)}
        skeletonRows={8}
      />
      {page.footer && <ListFooter {...page.footer} />}
    </Section>
  );
};

export default memo(CapturedFiles);
