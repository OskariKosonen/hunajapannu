import { memo, useId, useState } from "react";
import { commandStart, commandText } from "../lib/commandText";
import { describeCommand } from "../lib/explain";
import { formatNumber } from "../lib/format";
import { cx } from "../lib/cx";

/**
 * A command in a table: what it does, and under it the command as evidence.
 * Some are scripts of thousands of characters, so only the first two lines
 * show until the reader asks for the rest, which unfolds in place.
 *
 * @param {string} command
 * @param {React.ReactNode} [title]  Instead of the explanation.
 * @param {React.ReactNode} [note]   A line between the two.
 */
const LONG = 160;

const CommandText = ({ command, title, note }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  const text = commandText(command);
  const says = title ?? describeCommand(command);
  const long = text.length > LONG;
  return (
    <div className="min-w-0">
      {says && <p>{says}</p>}
      {note && <p className="text-sm text-fg-muted">{note}</p>}
      <code
        id={id}
        className={cx(
          "mono [overflow-wrap:anywhere]",
          says && "text-sm text-fg-subtle",
          // Not `block` beside line-clamp: it would win, and nothing be clamped.
          open ? "block whitespace-pre-wrap [tab-size:2]" : "line-clamp-2"
        )}
      >
        {open || !long ? text : commandStart(command)}
      </code>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={id}
          className="link min-h-11 font-sans text-sm text-fg-muted nav:min-h-8"
        >
          {open ? "Show less" : `Show all ${formatNumber(text.length)} characters`}
        </button>
      )}
    </div>
  );
};

export default memo(CommandText);
