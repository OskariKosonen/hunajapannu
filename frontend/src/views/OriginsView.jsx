import { lazy, memo, Suspense } from "react";
import Panel from "../components/ui/Panel";
import OriginsPanel from "../components/OriginsPanel";
import ConcentrationPanel from "../components/ConcentrationPanel";
import IpCheck from "../components/IpCheck";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useUrlState } from "../hooks/useUrlState";
import { useTitleDetail, searchTitle } from "../hooks/useTitle";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";

// The outlines are 26 kB compressed and only this view draws them.
const WorldMap = lazy(() => import("../components/WorldMap"));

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
  // The same denominator the overview uses for each country's share.
  const summaryApi = useApi(API.SUMMARY);

  return (
    <div className="space-y-4">
      <ErrorBoundary name="World map">
        <Panel title="Where attacks come from">
          {/* The map's own proportions plus its caption and key, held while
              the outlines and the figures load. */}
          <div className="mx-auto max-w-5xl">
            <Suspense fallback={<div className="aspect-[1000/510]" aria-hidden="true" />}>
              <WorldMap
                countries={countriesApi.rows}
                total={summaryApi.raw?.lifetimeEvents}
              />
            </Suspense>
          </div>
        </Panel>
      </ErrorBoundary>
      {/* The address check is first on a phone, where a long table would bury
          it, and tops the side column on a wide screen. */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:items-start">
        <div id="check" className="xl:col-start-2">
          <ErrorBoundary name="Address check">
            <IpCheck key={checked} value={checked} onCheck={setChecked} />
          </ErrorBoundary>
        </div>
        <div id="networks" className="xl:col-start-1 xl:row-span-2 xl:row-start-1">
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
          />
        </ErrorBoundary>
        </div>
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
    </div>
  );
};

export default memo(OriginsView);
