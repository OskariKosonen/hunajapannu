import PageLink from "../ui/PageLink";
import { useAnswers } from "../../hooks/useAnswers";
import { nextPage } from "../../lib/pages";

/** The last thing on every page: the next question, with its answer. */
const NextQuestion = ({ page }) => {
  const next = nextPage(page.id);
  const answers = useAnswers([next.id]);
  return (
    <PageLink
      to={next.id}
      plain
      className="group mt-section block border-t border-line py-[clamp(34px,4vw,56px)]"
    >
      <span className="block text-question font-medium text-honey">Next: {next.question}</span>
      {/* Two lines on a phone whatever the answer turns out to be. */}
      <strong className="mt-3 block min-h-[2.24em] max-w-[21em] text-balance text-h2 font-medium transition-colors group-hover:text-honey md:min-h-[1.12em]">
        {answers[next.id].text}
      </strong>
    </PageLink>
  );
};

export default NextQuestion;
