import { memo } from "react";
import OriginsPanel from "../components/OriginsPanel";
import ConcentrationPanel from "../components/ConcentrationPanel";
import IpCheck from "../components/IpCheck";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useUrlState } from "../hooks/useUrlState";
import { useTitleDetail, searchTitle } from "../hooks/useTitle";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";

const OriginsView = () => {
  const [view, setView] = useUrlState("origins", "countries");
  const [search, setSearch] = useUrlState("asn");
  const [checked, setChecked] = useUrlState("check");
  const debounced = useDebounced(search, SEARCH_DEBOUNCE_MS);
  // The search only applies to networks, so it only shows in that view.
  useTitleDetail(
    view === "asn" ? (debounced ? searchTitle(debounced, "Networks") : "Networks") : ""
  );
  const countriesApi = useApi(buildUrl(API.TOP_COUNTRIES, { limit: PAGE_SIZE.COUNTRIES }));
  const asnApi = useApi(buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.ASN, search: debounced }));
  const concentrationApi = useApi(API.CONCENTRATION);

  return (
    // The address check is first on a phone, where a long table would bury it,
    // and tops the side column on a wide screen.
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:items-start">
      <ErrorBoundary name="Address check">
        <IpCheck key={checked} value={checked} onCheck={setChecked} className="xl:col-start-2" />
      </ErrorBoundary>
      <ErrorBoundary name="Attack origins">
        <OriginsPanel
          view={view}
          onView={setView}
          topCountries={countriesApi.rows}
          countriesError={countriesApi.error}
          countriesLoading={countriesApi.loading}
          topAsn={asnApi.rows}
          asnError={asnApi.error}
          asnLoading={asnApi.loading}
          asnTotal={asnApi.total}
          search={search}
          onSearch={setSearch}
          className="xl:col-start-1 xl:row-span-2 xl:row-start-1"
        />
      </ErrorBoundary>
      {/* The overview already shows each country's share; this side answers
          the question a defender asks next. */}
      <ErrorBoundary name="Concentration">
        <ConcentrationPanel
          data={concentrationApi.raw}
          loading={concentrationApi.loading}
          error={concentrationApi.error}
          className="xl:sticky xl:top-[4.5rem] xl:col-start-2"
        />
      </ErrorBoundary>
    </div>
  );
};

export default memo(OriginsView);
