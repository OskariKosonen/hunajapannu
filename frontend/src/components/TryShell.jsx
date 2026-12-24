import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import Panel from "./ui/Panel";
import Button from "./ui/Button";
import { useMediaQuery } from "../hooks/useApi";
import { formatNumber } from "../lib/format";
import { explainStep } from "../lib/explain";
import { MAX_INPUT, promptOf } from "../lib/shell/run";
import { suggest } from "../lib/shell/guide";
import { compareText } from "../lib/shell/lookup";

/**
 * The simulated shell: a transcript that grows with the page, a prompt under
 * it, and suggestions beside it.
 *
 * Under each command stands what it does and how often real bots have run it,
 * in the site's own type, so the page's voice and the machine's are never
 * mistaken for each other.
 */

/** Columns only line up unwrapped; everything else reads better wrapped. */
const isTable = (text) => text.split("\n").filter((l) => /\S {2,}\S/.test(l)).length > 1;

const Output = ({ kind, text }) => {
  if (kind === "note") return <p className="my-1 font-sans text-sm text-info">{text}</p>;
  return (
    <pre
      className={`font-mono text-fg-muted ${
        isTable(text) ? "overflow-x-auto custom-scrollbar whitespace-pre" : "whitespace-pre-wrap [overflow-wrap:anywhere]"
      }`}
    >
      {text.replace(/\n$/, "")}
    </pre>
  );
};

const Entry = memo(({ entry }) => (
  <div>
    <div className="[overflow-wrap:anywhere]">
      <span className="text-accent">{entry.prompt}</span> <span className="text-fg">{entry.line}</span>
    </div>
    {entry.output.map((o, i) => (
      <Output key={i} {...o} />
    ))}
    <div className="mb-4 mt-1.5 border-l-2 border-line-strong pl-3 font-sans text-sm">
      {entry.meaning && <p className="text-fg-muted">{entry.meaning}.</p>}
      {/* Holds the height of the usual answer while it is on its way. */}
      <p className="min-h-[2.5rem] text-fg sm:min-h-[1.25rem]">
        {entry.found === undefined ? (
          <span className="text-fg-subtle">Looking up how often bots run this…</span>
        ) : entry.found === null ? (
          <span className="text-fg-subtle">Could not look up how often bots run this.</span>
        ) : (
          compareText(entry.found)
        )}
      </p>
    </div>
  </div>
));
Entry.displayName = "Entry";

const Suggestion = ({ command, total, onRun }) => (
  <button
    type="button"
    onClick={() => onRun(command)}
    className="block w-full rounded-md border border-line bg-surface-2 px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-surface-3"
  >
    <span className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 truncate font-mono text-[0.8125rem] text-fg">{command}</span>
      {total != null && <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{formatNumber(total)}</span>}
    </span>
    <span className="mt-0.5 block text-xs text-fg-subtle">{explainStep(command)}</span>
  </button>
);

const SHOWN = 4;

const TryShell = ({ machine, login, entries, commandRows, onRun, onFinish }) => {
  const inputId = useId();
  const [value, setValue] = useState("");
  // Which earlier line the arrow keys are on; null is the line being typed.
  const [recalled, setRecalled] = useState(null);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const formTop = useRef(null);
  const panelRef = useRef(null);
  // On a touch screen, focus opens the keyboard over the suggestions.
  const keyboard = useMediaQuery("(pointer: fine)");

  useEffect(() => {
    if (keyboard) {
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    // The login form that had the focus is gone. Without a keyboard, bring the
    // prompt and the suggestions onto one screen instead.
    panelRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView?.({ block: "start" });
  }, [keyboard]);

  const typed = useMemo(() => entries.map((e) => e.line), [entries]);
  const { look, attack } = useMemo(() => suggest(typed, commandRows), [typed, commandRows]);

  const submit = (line) => {
    if (!line.trim()) return;
    formTop.current = formRef.current?.getBoundingClientRect().top ?? null;
    setValue("");
    setRecalled(null);
    onRun(line.trim());
    // A suggestion disappears once it is used, and would take the focus along.
    if (keyboard) inputRef.current?.focus({ preventScroll: true });
  };

  // The transcript pushes the prompt down as it grows. Scrolling by the same
  // amount keeps the prompt and the suggestions where the finger just was,
  // which is what a terminal does.
  useLayoutEffect(() => {
    if (formTop.current === null || !formRef.current) return;
    const moved = formRef.current.getBoundingClientRect().top - formTop.current;
    formTop.current = null;
    if (moved > 0) window.scrollBy(0, moved);
  }, [entries]);

  const recall = (step) => {
    if (!typed.length) return;
    const from = recalled ?? typed.length;
    const next = Math.min(Math.max(from + step, 0), typed.length);
    setRecalled(next === typed.length ? null : next);
    setValue(next === typed.length ? "" : typed[next]);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:items-start">
      <Panel
        ref={panelRef}
        tabIndex={-1}
        className="scroll-mt-28 focus:outline-none"
        title="Simulated shell"
        actions={
          <Button onClick={onFinish} disabled={!entries.length}>
            Finish and compare
          </Button>
        }
      >
        <div className="rounded-md border border-line bg-canvas px-3.5 py-3 font-mono text-[0.8125rem] leading-relaxed">
          <div role="log" aria-live="polite" aria-label="Shell output" className="min-h-[9rem]">
            <p className="mb-4 font-sans text-sm text-fg-muted">
              Logged in as <span className="font-mono text-fg">{machine.user}</span>.{" "}
              {login.attempts == null
                ? "The password could not be looked up just now, so you were let in without."
                : `Bots have tried that password ${login.attempts === 1 ? "once" : `${formatNumber(login.attempts)} times`}, with ${formatNumber(login.pairs)} ${login.pairs === 1 ? "username" : "usernames"}.`}{" "}
              Type a command, or tap one of the suggestions.
            </p>
            {entries.map((e) => (
              <Entry key={e.id} entry={e} />
            ))}
          </div>
          <form
            ref={formRef}
            onSubmit={(e) => {
              e.preventDefault();
              submit(value);
            }}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3 sm:flex-nowrap"
          >
            {/* A line of its own on a phone, where it would leave no room to type. */}
            <label htmlFor={inputId} className="min-w-0 basis-full truncate text-accent sm:max-w-[45%] sm:shrink-0 sm:basis-auto">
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
              className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2.5 text-[16px] text-fg placeholder:font-sans placeholder:text-fg-subtle focus:border-accent/60 focus:outline-none sm:text-[0.8125rem]"
            />
            <Button type="submit" size="md" disabled={!value.trim()}>
              Run
            </Button>
          </form>
        </div>
      </Panel>

      <Panel title="What bots run" className="lg:sticky lg:top-20">
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm text-fg-muted">To look around, most run first</h3>
            <div className="space-y-1.5">
              {look.slice(0, SHOWN).map((s) => (
                <Suggestion key={s.command} {...s} onRun={submit} />
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm text-fg-muted">The next step of a typical attack</h3>
            <Suggestion command={attack.command} onRun={submit} />
          </div>
        </div>
      </Panel>
    </div>
  );
};

export default memo(TryShell);
