import { memo, useId, useState } from "react";
import PageLink from "../ui/PageLink";
import { useCapturedFile } from "../../hooks/useCapturedFile";
import { verdictText } from "../../lib/files";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * A script somebody ran, with a note beside each line that has one. Folded, it
 * shows the lines that do something and how many there are; unfolded, all of
 * it, numbered, in place.
 *
 * @param {object} step  A script step from lib/transcript.js.
 */
const FOLDED = 6;

const Script = ({ step }) => {
  const { lines, unit, text } = step;
  const [open, setOpen] = useState(false);
  const id = useId();
  const file = useCapturedFile(text);

  const telling = lines.filter((l) => l.key);
  // Nothing in it understood well enough to pick lines by: show how it starts.
  const folded = (telling.length > 0 ? telling : lines.filter((l) => l.text.trim())).slice(0, FOLDED);
  const shown = open ? lines : folded;
  const foldable = folded.length < lines.length;
  const first = lines.find((l) => l.text.trim())?.text ?? "";

  return (
    <div className="min-w-0">
      <p>
        {first.startsWith("#!") ? <span className="mono">{first.slice(0, 60)}</span> : `One command of ${formatNumber(lines.length)} ${unit}.`}{" "}
        {foldable && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className="link inline-flex min-h-8 items-center">
            {open ? "Show less" : `Show all ${formatNumber(lines.length)} ${unit}`}
          </button>
        )}
      </p>
      <ol id={id} className="mt-1.5">
        {shown.map((l) => (
          <li
            key={l.number}
            className="grid grid-cols-[2.6rem_minmax(0,1fr)] md:grid-cols-[2.6rem_minmax(0,1.15fr)_minmax(0,1fr)] md:gap-x-7"
          >
            <span aria-hidden="true" className="select-none pr-3 text-right text-2xs leading-6 tabular-nums text-fg-subtle">
              {l.number}
            </span>
            {/* Its own indentation, up to a point: a phone has no room for more. */}
            <code className="mono whitespace-pre-wrap leading-6 [overflow-wrap:anywhere] [tab-size:2]">{(open ? l.text : l.text.trimStart()) || " "}</code>
            {l.note && (
              <span className={cx("col-start-2 pb-1.5 text-sm leading-6 text-fg-muted md:col-start-3 md:pb-0")}>{l.note}</span>
            )}
          </li>
        ))}
      </ol>
      {file && (
        <p className="mt-2 text-sm text-fg-muted">
          This is one of the{" "}
          <PageLink to="left" params={{ file: file.sha256 }} hash="files">
            captured files
          </PageLink>
          . {verdictText(file)}
        </p>
      )}
    </div>
  );
};

export default memo(Script);
