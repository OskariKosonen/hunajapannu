import { cx } from "../../lib/cx";

/**
 * One part of a page: its own small question, the answer as a heading, and the
 * evidence. No box. Space is what separates it from the part before it.
 *
 * <Section id="servers" question="Where did they download them from?"
 *          title="86 servers. 58 of them were used on a single day."
 *          lede="Taken from the wget and curl commands attackers typed.">
 *
 * @param {string} [id]               Anchor, for links and the aliases in lib/pages.js.
 * @param {React.ReactNode} [lede]    One or two sentences under the heading.
 * @param {[number, number]} [minLines]  Height to hold for the heading, in lines
 *   on a phone and on a desktop, when it waits for figures and is in view.
 * @param {boolean} [tight]           For the first part under a page's figure.
 */
const LINES = { 1: "min-h-[1.12em]", 2: "min-h-[2.24em]", 3: "min-h-[3.36em]", 4: "min-h-[4.48em]" };
const LINES_MD = { 1: "md:min-h-[1.12em]", 2: "md:min-h-[2.24em]", 3: "md:min-h-[3.36em]", 4: "md:min-h-[4.48em]" };

const Section = ({ id, question, title, lede, minLines, tight = false, className = "", children }) => {
  const headingId = id && title ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={cx(tight ? "mt-[clamp(56px,6vw,88px)]" : "mt-section", className)}>
      {question && <p className="text-question font-medium text-honey">{question}</p>}
      {title && (
        <h2 id={headingId} className={cx(
            "max-w-[21em] text-h2 font-medium",
            question && "mt-[0.3em]",
            minLines && LINES[minLines[0]],
            minLines && LINES_MD[minLines[1]]
          )}>
          {title}
        </h2>
      )}
      {lede && <p className="mt-5 max-w-[40em] text-lede text-fg-muted">{lede}</p>}
      {children}
    </section>
  );
};

export default Section;
