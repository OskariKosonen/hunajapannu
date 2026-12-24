import { memo, useId, useState } from "react";
import PageLink from "../ui/PageLink";
import { useCapturedFile } from "../../hooks/useCapturedFile";
import { verdictText } from "../../lib/files";
import { formatNumber } from "../../lib/format";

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

  // Each thing it does once, however many times it does it.
  const telling = lines.filter((l, i) => l.key && lines.findIndex((m) => m.key && m.note === l.note) === i);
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
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className="link ml-2.5 inline-flex min-h-8 items-center">
            {open ? "Show less" : `Show all ${formatNumber(lines.length)} ${unit}`}
          </button>
        )}
      </p>
      <ol id={id} className="mt-1.5">
        {shown.map((l) => (
          <li
            key={l.number}
            // The same columns as the steps around it.
            className="md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-x-7"
          >
            <span className="grid grid-cols-[2.1rem_minmax(0,1fr)] gap-x-3">
              <span aria-hidden="true" className="select-none text-right text-2xs leading-6 tabular-nums text-fg-subtle">
                {l.number}
              </span>
              {/* Folded, the lines have lost what they were indented under. */}
              <code className="mono whitespace-pre-wrap leading-6 [overflow-wrap:anywhere] [tab-size:2]">
                {(open ? l.text : l.text.trimStart()) || " "}
              </code>
            </span>
            {l.note && <span className="block pb-1.5 pl-[2.85rem] text-sm leading-6 text-fg-muted md:pb-0 md:pl-0">{l.note}</span>}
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
