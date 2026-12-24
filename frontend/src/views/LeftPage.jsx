import { memo, useMemo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Clause from "../components/ui/Clause";
import CapturedFiles from "../components/CapturedFiles";
import DownloadServers from "../components/DownloadServers";
import FileSquares, { VerdictSquare } from "../components/figures/FileSquares";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useTitleDetail, searchTitle } from "../hooks/useTitle";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";
import { leftAnswer } from "../lib/answers";
import { VERDICTS } from "../lib/fileKind";
import { fileMatches, fileVerdict } from "../lib/files";
import { formatNumber } from "../lib/format";
import { replaceAndTell } from "../lib/nav";
import { pageById } from "../lib/pages";

/**
 * What they leave behind: every captured file as a square and as a row, then
 * the servers they came from.
 *
 * All files are here at once, so the sentence, the key and the search narrow
 * the squares and the table together, without a request.
 *
 * How tall the squares are depends on the busiest month, which is not known
 * until they arrive. So nothing is drawn below them before that, and nothing
 * has to move when they do.
 */

// Lit until the reader picks something else: the files nobody had seen before.
const AT_REST = "notFound";

/**
 * Longer than the page will be. A link to the servers scrolls far down it the
 * moment they appear, and the footer must not have been there before.
 */
const Waiting = ({ children }) => (
  <p aria-busy="true" className="min-h-[12000px] pt-10 text-sm text-fg-subtle">
    {children}
  </p>
);

/** The verdicts with their counts: the squares' key, and a filter. */
const VerdictKey = ({ verdicts, verdict, lit }) => (
  <ul aria-label="What VirusTotal says" className="mt-2 grid gap-x-7 text-sm sm:flex sm:flex-wrap">
    {VERDICTS.filter((v) => verdicts[v.id] > 0).map((v) => (
      <li key={v.id}>
        <Clause
          plain
          set={{ verdict: v.id, file: null }}
          active={verdict === v.id}
          className="inline-flex min-h-11 items-center gap-2.5 tabular-nums text-fg-muted nav:min-h-9"
        >
          <VerdictSquare verdict={v.id} lit={lit === v.id} />
          {formatNumber(verdicts[v.id])} {v.label}
        </Clause>
      </li>
    ))}
  </ul>
);

const LeftPage = () => {
  const filesApi = useApi(buildUrl(API.FILES, { limit: PAGE_SIZE.ALL_FILES }));
  const hostsApi = useApi(buildUrl(API.PAYLOAD_HOSTS, { limit: 200 }));
  const [search, setSearch] = useUrlState("file");
  const [askedVerdict] = useUrlState("verdict");
  const [lifetime] = useUrlState("lifetime");
  const verdict = VERDICTS.some((v) => v.id === askedVerdict) ? askedVerdict : "";
  const debounced = useDebounced(search, SEARCH_DEBOUNCE_MS);
  useTitleDetail(debounced ? searchTitle(debounced, "Files") : "");

  // The API gives the newest thousand. Past that, it does the searching.
  const files = filesApi.rows;
  const partial = filesApi.total > files.length;
  const searchApi = useApi(partial && debounced ? buildUrl(API.FILES, { limit: PAGE_SIZE.ALL_FILES, search: debounced }) : null);
  const askServer = Boolean(partial && search);

  const query = search.trim();
  const rows = useMemo(() => {
    const found = askServer ? searchApi.rows : files.filter((f) => fileMatches(f, query));
    return verdict ? found.filter((f) => fileVerdict(f) === verdict) : found;
  }, [askServer, searchApi.rows, files, query, verdict]);
  const narrowed = Boolean(query || verdict);
  const lit = useMemo(() => (narrowed ? new Set(rows.map((f) => f.sha256)) : undefined), [narrowed, rows]);
  const selected = query && rows.length === 1 ? rows[0].sha256 : undefined;

  const answer = leftAnswer(filesApi.raw);
  const litVerdict = verdict || (query ? "" : AT_REST);
  const waiting = filesApi.loading && !filesApi.raw;

  const clause = ({ kind, value }) =>
    kind === "verdict" && {
      set: { verdict: value, file: null },
      active: verdict === value,
      className: litVerdict === value ? "text-honey !decoration-honey" : "",
    };

  return (
    <>
      <PageHeading question={pageById("left").question} answer={<Parts parts={answer.parts} filter={clause} />} minLines={[4, 2]} />

      {waiting ? (
        <Waiting>Loading the files.</Waiting>
      ) : (
        <>
          {files.length > 0 && (
            <ErrorBoundary name="The files by month">
              <div className="mt-[clamp(28px,3.6vw,52px)]">
                <FileSquares
                  files={files}
                  active={AT_REST}
                  lit={lit}
                  selected={selected}
                  onSelect={(row) => replaceAndTell({ file: row.sha256 === selected ? null : row.sha256, verdict: null })}
                >
                  {partial ? `Each square is one of the newest ${formatNumber(files.length)} files` : "Each square is one file"}, in the
                  month it was caught. Pick a square, or part of the sentence above.
                </FileSquares>
                {filesApi.raw?.verdicts && <VerdictKey verdicts={filesApi.raw.verdicts} verdict={verdict} lit={litVerdict} />}
              </div>
            </ErrorBoundary>
          )}

          <ErrorBoundary name="The files">
            <CapturedFiles
              api={filesApi}
              rows={rows}
              loading={filesApi.loading || (askServer && searchApi.loading)}
              partial={partial}
              total={partial && !verdict ? (askServer ? searchApi.total : filesApi.total) : rows.length}
              search={search}
              onSearch={setSearch}
              verdict={verdict}
            />
          </ErrorBoundary>

          {hostsApi.loading && !hostsApi.raw ? (
            <section id="servers" className="mt-section">
              <Waiting>Loading the servers.</Waiting>
            </section>
          ) : (
            <ErrorBoundary name="The servers">
              <DownloadServers api={hostsApi} lifetimeFilter={lifetime} />
            </ErrorBoundary>
          )}
        </>
      )}
    </>
  );
};

export default memo(LeftPage);
