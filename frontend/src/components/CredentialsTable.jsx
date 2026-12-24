import { memo } from "react";
import DataTable from "./ui/DataTable";
import ListFooter from "./ui/ListFooter";
import PickLink from "./ui/PickLink";
import SearchInput from "./ui/SearchInput";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { usePick, usePickFact } from "../hooks/usePick";
import { useShowMore } from "../hooks/useShowMore";
import { searchTitle, useTitleDetail } from "../hooks/useTitle";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";
import { formatDate, formatNumber } from "../lib/format";
import { plural } from "../lib/parts";
import { credPick } from "../lib/picks";

const COLUMNS = [
  {
    key: "login",
    header: "Username / password",
    phone: "title",
    mono: true,
    // Plain ink: when every password is lit, light stops meaning anything.
    render: (r) => (
      <PickLink pick={credPick(r.username, r.password)} className="-my-2 inline-block py-2">
        {r.username || "(none)"} / {r.password || "(none)"}
      </PickLink>
    ),
  },
  { key: "last_seen", header: "Last tried", width: "16%", phone: "hide", className: "text-fg-muted", render: (r) => formatDate(r.last_seen) },
  {
    key: "total",
    header: "Times tried",
    align: "right",
    width: "16%",
    phone: "aside",
    className: "text-fg",
    render: (r) => formatNumber(r.total),
  },
  {
    key: "unique_ips",
    header: "Addresses",
    align: "right",
    width: "16%",
    phone: "line",
    className: "text-fg-muted",
    render: (r) => formatNumber(r.unique_ips),
    phoneRender: (r) => `${Number(r.unique_ips) === 1 ? "1 address" : `${formatNumber(r.unique_ips)} addresses`}, last on ${formatDate(r.last_seen)}`,
  },
];

/**
 * Every login they have tried, most tried first, with a search over all of them.
 *
 * A pair that is being followed is in the list whatever its rank: somebody who
 * comes here from an attacker's page is looking for that one, and it is seldom
 * among the hundred most common.
 *
 * @param {number} shownAbove  How many of the most common ones the figure above
 *   shows, and speaks for in the follow bar.
 */
const CredentialsTable = ({ shownAbove = 0 }) => {
  const [search, setSearch] = useUrlState("cred");
  const debounced = useDebounced(search, SEARCH_DEBOUNCE_MS);
  useTitleDetail(debounced ? searchTitle(debounced, "Logins") : "");

  const api = useApi(buildUrl(API.CREDENTIALS, { limit: PAGE_SIZE.CREDS, search: debounced }));
  const topApi = useApi(buildUrl(API.CREDENTIALS, { limit: PAGE_SIZE.CREDS }));

  const { pick, isPicked } = usePick();
  const lit = (r) => isPicked(credPick(r.username, r.password));
  const wanted = pick?.kind === "cred" ? pick.value : null;
  const listed = api.rows.find(lit) ?? topApi.rows.find(lit);
  // Not among the common ones: ask for it by whichever half is there to ask by.
  const missing = wanted && !listed && topApi.rows.length > 0;
  const pickApi = useApi(missing ? buildUrl(API.CREDENTIALS, { limit: PAGE_SIZE.CREDS, search: wanted.password || wanted.username }) : null);
  const found = wanted ? (listed ?? pickApi.rows.find(lit)) : undefined;
  const above = topApi.rows.slice(0, shownAbove).some(lit);
  usePickFact(
    "login",
    found && !above ? `Tried ${plural(found.total, "time")} from ${plural(found.unique_ips, "address", "addresses")}.` : ""
  );

  const waiting = Boolean(missing && pickApi.loading && !found);
  const rows = waiting ? [] : !search && found && !api.rows.includes(found) && !api.rows.some(lit) ? [found, ...api.rows] : api.rows;
  const page = useShowMore(rows, { resetKey: search, total: api.total, name: "logins" });

  return (
    <>
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search usernames and passwords"
        resultLabel={api.total ? `${formatNumber(api.total)} pairs` : null}
        className="mt-7"
      />
      <DataTable
        label="Logins"
        className="mt-4"
        columns={COLUMNS}
        rows={page.shown}
        rowKey={(r) => credPick(r.username, r.password)}
        isPicked={lit}
        loading={api.loading || waiting}
        error={api.error}
        errorLabel="Could not load the logins"
        onRetry={api.refetch}
        emptyTitle={search ? "Nobody has tried a login with that in it." : "No logins have been recorded yet."}
        skeletonRows={25}
      />
      {page.footer && <ListFooter {...page.footer} />}
    </>
  );
};

export default memo(CredentialsTable);
