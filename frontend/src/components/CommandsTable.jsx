import { memo } from "react";
import CommandText from "./CommandText";
import Clause from "./ui/Clause";
import DataTable from "./ui/DataTable";
import ListFooter from "./ui/ListFooter";
import SearchInput from "./ui/SearchInput";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useCatalogue } from "../hooks/useCatalogue";
import { usePick, usePickFact } from "../hooks/usePick";
import { useShowMore } from "../hooks/useShowMore";
import { searchTitle, useTitleDetail } from "../hooks/useTitle";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";
import { formatNumber } from "../lib/format";
import { plural } from "../lib/parts";
import { techniqueInfo } from "../lib/techniqueNames";

/** The plain name first, and a filter; the code for whoever knows them by it. */
const Techniques = ({ row, active }) =>
  (row.tags ?? []).map((id) => (
    <span key={id} className="block">
      <Clause set={{ tag: id }} active={id === active} plain className="inline-block py-px">
        {techniqueInfo(id).name}
      </Clause>{" "}
      <span className="whitespace-nowrap text-2xs text-fg-subtle">{id}</span>
    </span>
  ));

const columnsFor = (tag) => [
  { key: "command", header: "What it does, and the command", phone: "title", render: (r) => <CommandText command={r.command} /> },
  {
    key: "tags",
    header: "Technique",
    width: "23%",
    className: "text-fg-muted",
    render: (r) => <Techniques row={r} active={tag} />,
    // Run together, in two lines at most. The codes are in the list above.
    phoneRender: (r) => [`${plural(r.unique_ips, "address", "addresses")}`, ...(r.tags ?? []).map((id) => techniqueInfo(id).name.toLowerCase())].join(", "),
  },
  { key: "total", header: "Times run", align: "right", width: "12%", phone: "aside", className: "text-fg", render: (r) => formatNumber(r.total) },
  {
    key: "unique_ips",
    header: "Addresses",
    align: "right",
    width: "11%",
    phone: "hide",
    className: "text-fg-muted",
    render: (r) => formatNumber(r.unique_ips),
  },
];

/**
 * The commands, most run first. Search and technique are applied by the
 * server, so this holds one page of results and not every command there is.
 */
const CommandsTable = () => {
  const { byId } = useCatalogue();
  const [search, setSearch] = useUrlState("cmd");
  const [tag, setTag] = useUrlState("tag", "all");
  const debounced = useDebounced(search, SEARCH_DEBOUNCE_MS);
  const technique = tag !== "all" ? techniqueInfo(tag, byId[tag]) : null;

  // Technique by its code: a name fills a tab on its own.
  const label = technique ? technique.id.slice(0, 9) : "Commands";
  useTitleDetail(debounced ? searchTitle(debounced, label) : technique ? `${label} · Commands` : "");

  const api = useApi(buildUrl(API.COMMANDS, { limit: PAGE_SIZE.COMMANDS, search: debounced, tag }));
  const page = useShowMore(api.rows, { resetKey: `${tag}|${search}`, total: api.total, name: "commands" });

  // A server or a file name can be read out of a command. Nothing else can.
  const { pick } = usePick();
  const wanted = pick?.kind === "host" || pick?.kind === "name" ? pick.value : null;
  const mentions = (r) => Boolean(wanted) && String(r.command).includes(wanted);
  const count = api.rows.filter(mentions).length;
  usePickFact("commands", count ? `In ${count} of the ${api.rows.length} commands listed here.` : "");

  return (
    <>
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search commands"
        resultLabel={api.total || !api.loading ? plural(api.total, "command") : null}
        className="mt-7"
      />
      {technique && (
        <p className="mt-5 max-w-[44em] text-fg-muted">
          <span className="font-medium text-honey">{technique.name}</span> <span className="text-2xs text-fg-subtle">{technique.id}</span>.{" "}
          {technique.explanation}{" "}
          <button type="button" onClick={() => setTag("all")} className="link min-h-8 text-fg">
            Show every technique
          </button>
        </p>
      )}
      <DataTable
        label="Commands"
        className="mt-4"
        columns={columnsFor(tag)}
        rows={page.shown}
        rowKey={(r) => r.command}
        isPicked={mentions}
        loading={api.loading}
        error={api.error}
        errorLabel="Could not load the commands"
        onRetry={api.refetch}
        emptyTitle={search || technique ? "None of the most run commands matches that." : "No commands have been recorded yet."}
        emptyHint={search && technique ? "The search looks only at commands with this technique." : undefined}
        skeletonRows={page.limit}
        skeletonRowClass="h-[122px] md:h-[71px]"
      />
      {page.footer && <ListFooter {...page.footer} />}
    </>
  );
};

export default memo(CommandsTable);
