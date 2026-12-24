import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import OriginsView from "./OriginsView";
import BotnetPeersPanel from "../components/BotnetPeersPanel";
import ClientsPanel from "../components/ClientsPanel";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, buildUrl } from "../hooks/useApi";
import { API } from "../lib/api";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const WhoPage = () => {
  const answers = useAnswers(["who"]);
  const clientsApi = useApi(API.CLIENTS);
  const peersApi = useApi(buildUrl(API.PEERS, { limit: 100 }));
  return (
    <>
      <PageHeading question={pageById("who").question} answer={<Parts parts={answers.who.parts} />} minLines={[3, 2]} />
      <Section tight id="map">
        <OriginsView />
      </Section>
      <Section id="tools">
        <ErrorBoundary name="Attack tools">
          <ClientsPanel data={clientsApi.raw} loading={clientsApi.loading} error={clientsApi.error} />
        </ErrorBoundary>
      </Section>
      <Section id="peers">
        <ErrorBoundary name="Botnet peers">
          <BotnetPeersPanel data={peersApi.raw} loading={peersApi.loading} error={peersApi.error} />
        </ErrorBoundary>
      </Section>
    </>
  );
};

export default memo(WhoPage);
