import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import OriginsView from "./OriginsView";
import BotnetView from "./BotnetView";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const WhoPage = () => {
  const answers = useAnswers(["who"]);
  return (
    <>
      <PageHeading question={pageById("who").question} answer={<Parts parts={answers.who.parts} />} minLines={[3, 2]} />
      <Section tight id="map">
        <OriginsView />
      </Section>
      <Section id="peers">
        <BotnetView />
      </Section>
    </>
  );
};

export default memo(WhoPage);
