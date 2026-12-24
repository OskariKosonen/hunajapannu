import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import Byline from "../components/layout/Byline";
import AboutView from "./AboutView";
import HistoryView from "./HistoryView";
import StatusView from "./StatusView";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const RunningPage = () => {
  const answers = useAnswers(["running"]);
  return (
    <>
      <PageHeading question={pageById("running").question} answer={<Parts parts={answers.running.parts} />} minLines={[4, 2]}>
        <Byline name="Built and run by Oskari Kosonen" className="mt-5" />
      </PageHeading>
      <Section tight id="year">
        <HistoryView />
      </Section>
      <Section id="now">
        <StatusView />
      </Section>
      <Section id="data">
        <AboutView />
      </Section>
    </>
  );
};

export default memo(RunningPage);
