import { memo, useMemo } from "react";
import DataTable from "./ui/DataTable";
import ListFooter from "./ui/ListFooter";
import ListSpace from "./ui/ListSpace";
import PickLink from "./ui/PickLink";
import SearchInput from "./ui/SearchInput";
import Tabs from "./ui/Tabs";
import { useShowMore } from "../hooks/useShowMore";
import { usePick } from "../hooks/usePick";
import { countryFlag, countryName, formatNumber } from "../lib/format";
import { networkName } from "../lib/networks";
import { shareOf } from "../lib/origins";
import { plural } from "../lib/parts";
import { pickKey } from "../lib/picks";

/**
 * Where the events come from, by country or by network. The exact figures
 * behind the map and the strip, and the way to both of them by keyboard: every
 * row follows its country or network, as pressing the picture does.
 *
 * Countries arrive whole and are searched here. Networks are searched by the
 * server, which knows the thousands that are not loaded.
 */
const FIGURE = { align: "right", className: "text-fg-muted" };
// Two lines on a phone, one on a wide screen.
const ROW = "h-[75px] md:h-12";

// Taller than its line of text, for a fingertip, without a taller row.
const HIT = "inline-block py-1 -my-1";

const EVENTS = { key: "total", header: "Events", align: "right", width: "21%", phone: "aside", className: "text-fg", render: (r) => formatNumber(r.total) };

const countryColumns = (total) => [
  {
    key: "country",
    header: "Country",
    phone: "title",
    render: (r) => (
      <>
        <span aria-hidden="true">{countryFlag(r.country_iso)}</span>{" "}
        <PickLink pick={pickKey("cc", r.country_iso)} className={HIT}>
          {countryName(r.country_iso)}
        </PickLink>
      </>
    ),
  },
  {
    key: "addresses",
    header: "Addresses",
    width: "21%",
    ...FIGURE,
    phone: "line",
    render: (r) => formatNumber(r.unique_ips),
    phoneRender: (r) => plural(r.unique_ips, "address", "addresses"),
  },
  EVENTS,
  { key: "share", header: "Of all events", width: "21%", ...FIGURE, phone: "aside", render: (r) => shareOf(r.total, total) },
];

const networkColumns = (known, runningTotal) => [
  {
    key: "network",
    header: "Network",
    phone: "title",
    render: (r) => (
      <PickLink pick={pickKey("asn", r.asn)} className={HIT}>
        {networkName(r.org) ?? (r.asn ? `AS${r.asn}` : "Unknown")}
      </PickLink>
    ),
  },
  {
    key: "asn",
    header: "AS number",
    width: "13%",
    className: "text-fg-muted",
    phone: "line",
    render: (r) => r.asn ?? "",
    phoneRender: (r) => `${r.asn ? `AS${r.asn}, ` : ""}${plural(r.unique_ips, "address", "addresses")}`,
  },
  { key: "addresses", header: "Addresses", width: "12%", ...FIGURE, phone: "hide", render: (r) => formatNumber(r.unique_ips) },
  { ...EVENTS, width: "14%" },
  { key: "share", header: "Share", width: "12%", ...FIGURE, phone: "aside", render: (r) => shareOf(r.total, known) },
  ...(runningTotal
    ? [{ key: "sum", header: "Added up", width: "12%", ...FIGURE, phone: "hide", render: (r) => shareOf(runningTotal.get(r.asn), known) }]
    : []),
];

/** The followed one is always in the table, also when its place is further down than the table goes. */
const withFollowed = (shown, followed, same) => (followed && !shown.some((r) => same(r, followed)) ? [...shown, followed] : shown);

const COUNTRY_KEY = (r) => r.country_iso ?? "unknown";
const NETWORK_KEY = (r) => r.asn ?? "unknown";

const CountryTable = ({ api, total, search }) => {
  const { pick, isPicked, toggle } = usePick();
  const columns = useMemo(() => countryColumns(total), [total]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? api.rows.filter((r) => countryName(r.country_iso).toLowerCase().includes(q) || r.country_iso?.toLowerCase() === q)
      : api.rows;
  }, [api.rows, search]);
  const page = useShowMore(rows, { resetKey: search, name: "countries", searchable: false });
  const followed = pick?.kind === "cc" && !search ? rows.find((r) => r.country_iso === pick.value) : null;
  if (api.loading && api.rows.length === 0) return <ListSpace rows={25} rowClassName={ROW} footer />;
  return (
    <>
      <DataTable
        label="Countries"
        columns={columns}
        rows={withFollowed(page.shown, followed, (a, b) => a.country_iso === b.country_iso)}
        rowKey={COUNTRY_KEY}
        isPicked={(r) => isPicked(pickKey("cc", r.country_iso))}
        open={(r) => (r.country_iso ? { go: () => toggle(pickKey("cc", r.country_iso)) } : null)}
        error={api.error}
        errorLabel="Could not load the countries"
        onRetry={api.refetch}
        emptyTitle={search ? "No country by that name has connected." : "No countries yet."}
      />
      {page.footer && <ListFooter {...page.footer} />}
    </>
  );
};

const NetworkTable = ({ api, known, search, followed }) => {
  const { isPicked, toggle } = usePick();
  const runningTotal = useMemo(() => {
    if (search) return null; // the rows between are missing
    let sum = 0;
    return new Map(api.rows.map((r) => [r.asn, (sum += Number(r.total))]));
  }, [api.rows, search]);
  const columns = useMemo(() => networkColumns(known, runningTotal), [known, runningTotal]);
  const page = useShowMore(api.rows, { resetKey: search, total: api.total, name: "networks" });
  // One row for a search: most look for one network, and most find it.
  if (api.loading && !api.raw) return <ListSpace rows={search ? 1 : 25} rowClassName={ROW} footer={!search} />;
  return (
    <>
      <DataTable
        label="Networks"
        columns={columns}
        rows={withFollowed(page.shown, search ? null : followed, (a, b) => a.asn === b.asn)}
        rowKey={NETWORK_KEY}
        isPicked={(r) => isPicked(pickKey("asn", r.asn))}
        open={(r) => (r.asn ? { go: () => toggle(pickKey("asn", r.asn)) } : null)}
        error={api.error}
        errorLabel="Could not load the networks"
        onRetry={api.refetch}
        emptyTitle={search ? "No network matches that search." : "No networks yet."}
      />
      {page.footer && <ListFooter {...page.footer} />}
    </>
  );
};

/**
 * @param {"countries"|"asn"} view   What ?origins= says.
 * @param {object} countriesApi, networksApi   From useApi().
 * @param {number} [total]           Every event there is.
 * @param {number} [known]           The events whose network is known.
 * @param {object} [followed]        The followed network's row, if there is one.
 * @param {string} search            The networks' search, as typed.
 * @param {string} searched          The one networksApi has asked for.
 */
const Origins = ({
  view,
  onView,
  countriesApi,
  networksApi,
  total,
  known,
  followed,
  search,
  searched,
  onSearch,
  countrySearch,
  onCountrySearch,
}) => {
  const networks = view === "asn";
  // Half the errors are behind the other tab, so the tab says so.
  const label = (text, api) =>
    api.error && api.rows.length === 0 ? (
      <>
        {text} <span className="text-danger">(not loaded)</span>
      </>
    ) : (
      text
    );
  return (
    <div>
      <Tabs
        label="Countries or networks"
        idPrefix="origins"
        value={networks ? "asn" : "countries"}
        onChange={onView}
        tabs={[
          { id: "countries", label: label("Countries", countriesApi) },
          { id: "asn", label: label("Networks", networksApi) },
        ]}
      />
      <div role="tabpanel" id="origins-panel" aria-labelledby={`origins-${networks ? "asn" : "countries"}`}>
        {networks ? (
          <>
            <SearchInput
              className="mt-4"
              value={search}
              onChange={onSearch}
              placeholder="Network or AS number"
              resultLabel={networksApi.total ? plural(networksApi.total, "network") : "\u00a0"}
            />
            <p className="mb-3 mt-3 text-sm text-fg-subtle">
              The AS number is what a network is known by on the internet. Shares are of the events whose network is known.
            </p>
            <NetworkTable api={networksApi} known={known} search={searched} followed={followed} />
          </>
        ) : (
          <>
            <SearchInput
              className="mb-3 mt-4"
              value={countrySearch}
              onChange={onCountrySearch}
              placeholder="Country"
              resultLabel={countriesApi.rows.length ? plural(countriesApi.rows.length, "country", "countries") : "\u00a0"}
            />
            <CountryTable api={countriesApi} total={total} search={countrySearch} />
          </>
        )}
      </div>
    </div>
  );
};

export default memo(Origins);
