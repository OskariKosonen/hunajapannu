import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import CommandsView from "./CommandsView";
import ProbePanel from "../components/ProbePanel";
import TunnelsPanel from "../components/TunnelsPanel";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, buildUrl } from "../hooks/useApi";
import { API } from "../lib/api";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const InsidePage = () => {
  const answers = useAnswers(["inside"]);
  const probesApi = useApi(buildUrl(API.PROBES, { limit: 50 }));
  const tunnelsApi = useApi(API.TUNNELS);
  return (
    <>
      <PageHeading question={pageById("inside").question} answer={<Parts parts={answers.inside.parts} />} minLines={[3, 2]} />
      <Section tight id="commands">
        <CommandsView />
      </Section>
      <Section id="probes">
        <ErrorBoundary name="Checks for a honeypot">
          <ProbePanel data={probesApi.raw} loading={probesApi.loading} error={probesApi.error} />
        </ErrorBoundary>
      </Section>
      <Section id="relay">
        <ErrorBoundary name="Relay attempts">
          <TunnelsPanel data={tunnelsApi.raw} loading={tunnelsApi.loading} error={tunnelsApi.error} />
        </ErrorBoundary>
      </Section>
    </>
  );
};

export default memo(InsidePage);
