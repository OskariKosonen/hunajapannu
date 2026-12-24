import { usePageFocus } from "../../hooks/usePageFocus";
import { cx } from "../../lib/cx";

/**
 * How every page opens: the question in honey, and the answer as the page's
 * one h1. Takes focus after a navigation, so there must be exactly one.
 *
 * <PageHeading question="What do they leave behind?" answer={<>476 files. …</>}>
 *   <p className="text-lede …">…</p>
 * </PageHeading>
 *
 * The answer is a sentence over live data: hand it the fallback sentence until
 * the figures arrive. `minLines` holds its height meanwhile, as lines on a
 * phone and on a desktop, so the figure below does not move.
 *
 * @param {React.ReactNode} answer
 * @param {[number, number]} [minLines]  e.g. [4, 2]
 * @param {React.ReactNode} [above]      Before the question: a way back.
 * @param {string} [sizeClass]          For a page that needs its first screen for something else.
 */
const LINES = { 1: "min-h-[1.07em]", 2: "min-h-[2.14em]", 3: "min-h-[3.21em]", 4: "min-h-[4.28em]", 5: "min-h-[5.35em]" };
const LINES_MD = {
  1: "md:min-h-[1.07em]",
  2: "md:min-h-[2.14em]",
  3: "md:min-h-[3.21em]",
  4: "md:min-h-[4.28em]",
  5: "md:min-h-[5.35em]",
};

const PageHeading = ({ question, answer, minLines, above, sizeClass = "text-h1", className = "", children }) => {
  const ref = usePageFocus();
  return (
    <header className={cx("pt-[clamp(20px,3.6vw,56px)]", className)}>
      {above}
      {question && <p className="text-question font-medium text-honey">{question}</p>}
      <h1
        ref={ref}
        tabIndex={-1}
        className={cx(
          "max-w-[22em] font-medium",
          sizeClass,
          question && "mt-[0.3em]",
          minLines && LINES[minLines[0]],
          minLines && LINES_MD[minLines[1]]
        )}
      >
        {answer}
      </h1>
      {children}
    </header>
  );
};

export default PageHeading;
