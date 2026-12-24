import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import Button from "./ui/Button";
import { TRY_GRID } from "./tryGrid";
import { useMediaQuery } from "../hooks/useApi";
import { cx } from "../lib/cx";
import { explainStep } from "../lib/explain";
import { formatNumber } from "../lib/format";
import { suggest } from "../lib/shell/guide";
import { compareText } from "../lib/shell/lookup";
import { MAX_INPUT, promptOf } from "../lib/shell/run";

/**
 * The visitor's visit, in the shape of the real ones on this site: when, what
 * was typed, what that does. Under the last step is the prompt, and under the
 * prompt the steps that could come next, taken from what bots run.
 *
 * What a command does and how often bots run it stand in the site's own type,
 * beside the machine's answer and never in it, so the two voices are not
 * mistaken for each other.
 */

/** Columns only line up unwrapped; everything else reads better wrapped. */
const isTable = (text) => text.split("\n").filter((l) => /\S {2,}\S/.test(l)).length > 1;

const Output = ({ kind, text }) => {
  if (kind === "note") return <p className="mt-1.5 text-sm text-fg">{text}</p>;
  const table = isTable(text);
  return (
    <pre
      // Wide enough for a screen of eighty columns; on a phone it moves sideways.
      tabIndex={table ? 0 : undefined}
      className={cx("mono mt-1 text-sm text-fg-muted", table ? "custom-scrollbar overflow-x-auto whitespace-pre" : "whitespace-pre-wrap [overflow-wrap:anywhere]")}
    >
      {text.replace(/\n$/, "")}
    </pre>
  );
};

/** "8 s", "1 min 20 s" since the login. */
const stamp = (ms) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
};

const Time = ({ children, now = false }) => (
  <span className={cx("text-2xs leading-[25px] tabular-nums", now ? "text-honey" : "text-fg-subtle")}>{children}</span>
);

const Entry = memo(function Entry({ entry, latest }) {
  return (
    <div className={cx(TRY_GRID, "border-b border-line py-3")}>
      <Time now={latest}>{stamp(entry.at)}</Time>
      <div className="min-w-0">
        <p className="mono [overflow-wrap:anywhere]">
          <span className="text-fg-subtle">{entry.prompt}</span> {entry.line}
        </p>
        {entry.output.map((o, i) => (
          <Output key={i} {...o} />
        ))}
      </div>
      <div className="col-start-2 mt-1.5 md:col-start-3 md:mt-0">
        {entry.meaning && <p className="text-fg-muted">{entry.meaning}.</p>}
        {/* Holds the height of the usual answer while it is on its way. */}
        <p className={cx("min-h-[50px]", entry.found ? "text-fg" : "text-fg-subtle")}>
          {entry.found === undefined
            ? "Looking up how often bots run this…"
            : entry.found === null
              ? "Could not look up how often bots run this."
              : compareText(entry.found)}
        </p>
      </div>
    </div>
  );
});

const Suggestion = ({ command, total, onRun }) => (
  <button
    type="button"
    onClick={() => onRun(command)}
    className={cx(TRY_GRID, "group w-full border-b border-line py-2.5 text-left transition-colors")}
  >
    <span />
    <span className="flex min-w-0 justify-between gap-4">
      <span className="mono min-w-0 [overflow-wrap:anywhere] underline decoration-data decoration-[1.5px] underline-offset-[0.22em] group-hover:text-honey group-hover:decoration-honey">
        {command}
      </span>{" "}
      {total != null && <span className="hidden shrink-0 text-sm tabular-nums text-fg-subtle md:inline">{formatNumber(total)} times</span>}
    </span>{" "}
    <span className="col-start-2 text-sm leading-[25px] text-fg-subtle md:col-start-3">
      {explainStep(command)}
      {/* Beside the command on a wide screen, where there is room for both. */}
      {total != null && <span className="tabular-nums md:hidden">. {formatNumber(total)} times</span>}
    </span>
  </button>
);

const SHOWN = 4;

const loginText = ({ attempts, pairs }) =>
  attempts == null
    ? "The password could not be looked up just now, so you were let in without."
    : `Bots have tried that password ${attempts === 1 ? "once" : `${formatNumber(attempts)} times`}, with ${formatNumber(pairs)} ${pairs === 1 ? "username" : "usernames"}.`;

/** The steps, and after them whatever the visit is at: the prompt, or its end. */
export const TryTranscript = ({ visit, done = false }) => (
  <div role="log" aria-live={done ? "off" : "polite"} aria-label="Your visit">
    <div className={cx(TRY_GRID, "border-b border-line py-3")}>
      <Time now={!done && visit.entries.length === 0}>0 s</Time>
      <p>
        Logged in as <span className="mono [overflow-wrap:anywhere]">{visit.machine.user}</span>
      </p>
      <p className="col-start-2 text-fg-muted md:col-start-3">{loginText(visit.login)}</p>
    </div>
    {visit.entries.map((e, i) => (
      <Entry key={e.id} entry={e} latest={!done && i === visit.entries.length - 1} />
    ))}
  </div>
);

/**
 * @param {boolean} arrived  The visitor has just logged in, and not come back to
 *   a visit under way: only then does the prompt take the focus.
 */
const TryShell = ({ visit, arrived, commandRows, onRun, onFinish }) => {
  const { machine, entries } = visit;
  const inputId = useId();
  const [value, setValue] = useState("");
  // Which earlier line the arrow keys are on; null is the line being typed.
  const [recalled, setRecalled] = useState(null);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const formTop = useRef(null);
  const topRef = useRef(null);
  // On a touch screen, focus opens the keyboard over the suggestions.
  const keyboard = useMediaQuery("(pointer: fine)");

  const justArrived = useRef(arrived);
  useEffect(() => {
    if (!justArrived.current) return;
    justArrived.current = false;
    if (keyboard) {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    // The login form that had the focus is gone. Without a keyboard, bring the
    // prompt and the suggestions onto one screen instead.
    topRef.current?.focus({ preventScroll: true });
    topRef.current?.scrollIntoView?.({ block: "start" });
  }, [keyboard]);

  const typed = useMemo(() => entries.map((e) => e.line), [entries]);
  const { look, attack } = useMemo(() => suggest(typed, commandRows), [typed, commandRows]);

  const submit = (line) => {
    if (!line.trim()) {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    formTop.current = formRef.current?.getBoundingClientRect().top ?? null;
    setValue("");
    setRecalled(null);
    onRun(line.trim());
    // A suggestion disappears once it is used, and would take the focus along.
    if (keyboard) inputRef.current?.focus({ preventScroll: true });
    else if (document.activeElement !== inputRef.current) topRef.current?.focus({ preventScroll: true });
  };

  // The transcript pushes the prompt down as it grows. Scrolling by the same
  // amount keeps the prompt and the suggestions where the finger just was,
  // which is what a terminal does.
  useLayoutEffect(() => {
    if (formTop.current === null || !formRef.current) return;
    const moved = formRef.current.getBoundingClientRect().top - formTop.current;
    formTop.current = null;
    if (moved > 0) window.scrollBy({ top: moved, behavior: "instant" });
  }, [entries]);

  const recall = (step) => {
    if (!typed.length) return;
    const from = recalled ?? typed.length;
    const next = Math.min(Math.max(from + step, 0), typed.length);
    setRecalled(next === typed.length ? null : next);
    setValue(next === typed.length ? "" : typed[next]);
  };

  return (
    <div ref={topRef} tabIndex={-1} className="focus:outline-none">
      <TryTranscript visit={visit} />
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
        className={cx(TRY_GRID, "items-end border-b border-line py-4")}
      >
        <span className="self-start md:self-end md:pb-2.5">
          <Time now>now</Time>
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 border-b-[1.5px] border-line-strong focus-within:border-honey md:flex-nowrap">
          {/* A line of its own on a phone, where it would leave no room to type. */}
          <label htmlFor={inputId} className="mono min-w-0 basis-full truncate text-fg-subtle md:max-w-[45%] md:shrink-0 md:basis-auto">
            <span className="sr-only">Command, at the prompt </span>
            {promptOf(machine)}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            value={value}
            maxLength={MAX_INPUT}
            onChange={(e) => {
              setValue(e.target.value);
              setRecalled(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                recall(e.key === "ArrowUp" ? -1 : 1);
              }
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            enterKeyHint="go"
            placeholder="type a command"
            // 16 px at least, or an iPhone zooms the page in on it.
            className="mono h-11 min-w-0 flex-1 bg-transparent text-[16px] text-fg placeholder:font-sans placeholder:text-fg-subtle focus:outline-none"
          />
        </div>
        <div className="col-start-2 mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 md:col-start-3 md:mt-0">
          <Button
            type="submit"
            size="md"
            variant="primary"
            // Keeps the focus in the field, and with it a phone's keyboard open.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
          >
            Run
          </Button>
          {entries.length > 0 && (
            <button type="button" onClick={onFinish} className="link min-h-11">
              Finish and compare
            </button>
          )}
        </div>
      </form>

      <h3 className={cx(TRY_GRID, "pt-6 text-sm text-fg-muted")}>
        <span className="col-start-2">What bots run most to look around</span>
      </h3>
      <div>
        {look.slice(0, SHOWN).map((s) => (
          <Suggestion key={s.command} {...s} onRun={submit} />
        ))}
      </div>
      <h3 className={cx(TRY_GRID, "pt-6 text-sm text-fg-muted")}>
        <span className="col-start-2">The next step of a typical attack</span>
      </h3>
      <div className="[&>button]:border-b-0">
        <Suggestion command={attack.command} onRun={submit} />
      </div>
    </div>
  );
};

export default memo(TryShell);
