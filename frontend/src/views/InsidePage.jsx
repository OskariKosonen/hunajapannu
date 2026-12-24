import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import CommandsView from "./CommandsView";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const InsidePage = () => {
  const answers = useAnswers(["inside"]);
  return (
    <>
      <PageHeading question={pageById("inside").question} answer={<Parts parts={answers.inside.parts} />} minLines={[3, 2]} />
      <Section tight id="commands">
        <CommandsView />
      </Section>
    </>
  );
};

export default memo(InsidePage);
