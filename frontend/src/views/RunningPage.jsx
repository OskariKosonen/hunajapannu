import { memo } from "react";
import ApiReference from "../components/ApiReference";
import HistoryFigure from "../components/HistoryFigure";
import IncidentList from "../components/IncidentList";
import IocExport from "../components/IocExport";
import Operations from "../components/Operations";
import SystemStatus from "../components/SystemStatus";
import ErrorBoundary from "../components/common/ErrorBoundary";
import Byline from "../components/layout/Byline";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import { useAnswers } from "../hooks/useAnswers";
import { useApi } from "../hooks/useApi";
import { useUrlState } from "../hooks/useUrlState";
import { API } from "../lib/api";
import { pageById } from "../lib/pages";

/**
 * How it is built and kept running, starting with the times it was not: every
 * day on a chart, what broke on which of them, whether it works now, how
 * changes get out, and the data itself.
 *
 * An incident has one number, on the chart, in the list and on the pipeline,
 * and each number leads to its entry in the list.
 */
const RunningPage = () => {
  const answers = useAnswers(["running"]);
  const history = useApi(API.HISTORY);
  const [range] = useUrlState("days", "all");
  return (
    <>
      <PageHeading question={pageById("running").question} answer={<Parts parts={answers.running.parts} />} minLines={[4, 2]}>
        <Byline name="Built and run by Oskari Kosonen" className="mt-5" />
      </PageHeading>

      <section id="year" tabIndex={-1} aria-labelledby="year-title" className="focus:outline-none mt-[clamp(20px,2.6vw,38px)]">
        <h2 id="year-title" className="sr-only">
          Every day since the start
        </h2>
        <ErrorBoundary name="Every day">
          <HistoryFigure api={history} />
        </ErrorBoundary>
      </section>

      <section aria-labelledby="incidents-title" className="mt-[clamp(56px,6vw,88px)]">
        <h2 id="incidents-title" className="sr-only">
          What broke, newest first
        </h2>
        <ErrorBoundary name="Incidents">
          <IncidentList days={history.raw?.days} range={range} />
        </ErrorBoundary>
      </section>

      <ErrorBoundary name="Status">
        <SystemStatus />
      </ErrorBoundary>

      <Section
        id="changes"
        question="How do changes get out, and who hears about trouble?"
        title="A bad deploy rolls itself back, and silence raises an alarm within the hour."
      >
        <Operations />
      </Section>

      <Section
        id="data"
        question="Can others use the data?"
        title="It is open to everyone, and no key is needed."
        lede="Take the indicators for a block list, a SIEM or a ticket. A defanged copy writes 1.2.3[.]4, so nothing in it turns into a live link where it is pasted."
      >
        <ErrorBoundary name="Export">
          <div className="mt-8">
            <IocExport endpoint={API.IOCS} />
          </div>
        </ErrorBoundary>
        <ErrorBoundary name="Public API">
          <div id="api" className="mt-16">
            <h3 className="text-2xl font-medium tracking-[-0.022em]">The API behind this site</h3>
            <ApiReference />
          </div>
        </ErrorBoundary>
      </Section>
    </>
  );
};

export default memo(RunningPage);
