import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import MalwareView from "./MalwareView";
import { pageById } from "../lib/pages";
import { useAnswers } from "../hooks/useAnswers";

const LeftPage = () => {
  const answers = useAnswers(["left"]);
  return (
    <>
      <PageHeading question={pageById("left").question} answer={<Parts parts={answers.left.parts} />} minLines={[3, 2]} />
      <Section tight id="files">
        <MalwareView />
      </Section>
    </>
  );
};

export default memo(LeftPage);
