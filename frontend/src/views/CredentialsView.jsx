import { memo } from "react";
import TopCredentialsPanel from "../components/TopCredentialsPanel";
import PasswordCheck from "../components/PasswordCheck";
import PasswordAnatomy from "../components/PasswordAnatomy";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useUrlState } from "../hooks/useUrlState";
import { useTitleDetail, searchTitle } from "../hooks/useTitle";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";

const CredentialsView = () => {
  const [search, setSearch] = useUrlState("cred");
  const debounced = useDebounced(search, SEARCH_DEBOUNCE_MS);
  useTitleDetail(debounced ? searchTitle(debounced, "Credentials") : "");
  const credsApi = useApi(buildUrl(API.CREDENTIALS, { limit: PAGE_SIZE.CREDS, search: debounced }));
  const summaryApi = useApi(API.SUMMARY);
  const anatomyApi = useApi(API.CREDS_ANATOMY);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
      <ErrorBoundary name="Top credentials">
        <TopCredentialsPanel
          creds={credsApi.rows}
          credsError={credsApi.error}
          credsLoading={credsApi.loading}
          credsTotal={credsApi.total}
          search={search}
          onSearch={setSearch}
        />
      </ErrorBoundary>
      <div className="space-y-4">
        <ErrorBoundary name="What bots guess">
          <PasswordAnatomy data={anatomyApi.raw} loading={anatomyApi.loading} error={anatomyApi.error} />
        </ErrorBoundary>
        <div id="check">
          <ErrorBoundary name="Password check">
            <PasswordCheck endpoint={API.PASSWORD_RANGE} uniqueCredCount={summaryApi.raw?.uniqueCredCount} />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};

export default memo(CredentialsView);
