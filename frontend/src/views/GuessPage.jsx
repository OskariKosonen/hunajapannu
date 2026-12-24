import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import CredentialsView from "./CredentialsView";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const GuessPage = () => {
  const answers = useAnswers(["guess"]);
  return (
    <>
      <PageHeading question={pageById("guess").question} answer={<Parts parts={answers.guess.parts} />} minLines={[3, 2]} />
      <Section tight id="pairs">
        <CredentialsView />
      </Section>
    </>
  );
};

export default memo(GuessPage);
