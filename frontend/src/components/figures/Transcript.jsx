import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Button from "../ui/Button";
import PageLink from "../ui/PageLink";
import PickLink from "../ui/PickLink";
import Script from "./Script";
import { transcriptOf } from "../../lib/transcript";
import { techniqueInfo } from "../../lib/techniqueNames";
import { credPick } from "../../lib/picks";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * One visit, start to finish: when, what was sent, and what that does.
 *
 * <Transcript events={data.events} id={session_id} autoPlay heading={<h2>…</h2>} />
 *
 * Every step is on the page from the first moment, in text quiet enough to
 * tell it has not happened yet and strong enough to read. Playing it lights
 * the steps up at the attacker's own pace, against the clock. Nothing is
 * typed out, folded away, scrolled in a box or moved.
 *
 * @param {Array<object>} events     /sessions/<id> events
 * @param {string} id                The session's id: it plays once per page load.
 * @param {React.ReactNode} [question]  A line over the heading.
 * @param {React.ReactNode} heading  Stands beside the play button; under it on a phone.
 * @param {boolean} [autoPlay]       Start on its own, unless motion is unwelcome.
 * @param {number} [limit]           Steps to show before "Show more".
 * @param {boolean} [techniques]     Name the ATT&CK techniques under each step.
 */

// Slower than this and nobody waits for the end.
const LONGEST = 30_000;
// Over before it can be watched.
const SHORTEST = 1_500;

const played = new Set();
const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const seconds = (ms) => `${formatNumber(Math.round(ms / 100) / 10)}`;
const clockText = (ms) => (ms / 1000).toFixed(1);

/** "0.4 s", "12.3 s", "4 min 10 s": when a step happened. */
const stamp = (ms) => {
  if (ms < 100_000) return `${clockText(ms)} s`;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 100) return `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

const Techniques = ({ tags }) => (
  <span className="mt-0.5 flex flex-wrap gap-x-5 text-2xs text-fg-subtle">
    {tags.map((id) => (
      <span key={id}>
        <PageLink to="inside" params={{ tag: id }} hash="techniques" className="inline-flex min-h-6 items-center">
          {techniqueInfo(id).name}
        </PageLink>{" "}
        {id}
      </span>
    ))}
  </span>
);

/** What was sent, and what it does. A one-liner has a row for each of its steps. */
const rowsOf = (step) => {
  if (step.kind === "connection") return [{ sent: "opens a connection", says: "Has found the server and connects" }];
  if (step.kind === "login") {
    return [
      {
        sent: (
          <PickLink pick={credPick(step.username, step.password)} className="mono inline-block">
            {step.username || "(no username)"} / {step.password || "(no password)"}
          </PickLink>
        ),
        says: step.worked ? "Gets in with this login" : "Tries this login",
      },
    ];
  }
  return step.rows.map((r) => ({
    sent: (
      <span className="mono" title={r.omitted > 0 ? r.full : undefined}>
        {r.text}
        {r.omitted > 0 && <span className="font-sans text-fg-subtle"> +{formatNumber(r.omitted)} characters</span>}
      </span>
    ),
    says: r.note,
  }));
};

const GRID =
  "grid grid-cols-[3.1rem_minmax(0,1fr)] gap-x-2.5 md:grid-cols-[4rem_minmax(0,1.15fr)_minmax(0,1fr)] md:gap-x-7";

const Step = memo(function Step({ step, on, now, techniques }) {
  const tone = on ? "text-fg" : "text-fg-subtle";
  const time = (
    <span className={cx("text-2xs leading-[25px] tabular-nums", now ? "text-honey" : "text-fg-subtle")}>{stamp(step.at)}</span>
  );
  const tags = techniques && step.tags.length > 0 && <Techniques tags={step.tags} />;
  const says = cx("transition-colors duration-300", on ? (now ? "text-fg" : "text-fg-muted") : "text-fg-subtle");

  if (step.kind === "script") {
    return (
      <li className={cx("grid grid-cols-[3.1rem_minmax(0,1fr)] gap-x-2.5 border-b border-line py-2.5 transition-colors duration-300 md:grid-cols-[4rem_minmax(0,1fr)] md:gap-x-7", tone)}>
        {time}
        <div className="min-w-0">
          <Script step={step} />
          {tags}
        </div>
      </li>
    );
  }
  return (
    <li className="border-b border-line py-2.5">
      {rowsOf(step).map((row, i) => (
        <div key={i} className={cx(GRID, i > 0 && "mt-1.5")}>
          {i === 0 ? time : <span />}
          <span className={cx("min-w-0 transition-colors duration-300 [overflow-wrap:anywhere]", tone)}>{row.sent}</span>
          <span className={cx("col-start-2 md:col-start-3", says)}>
            {row.says}
            {i === 0 && tags}
          </span>
        </div>
      ))}
    </li>
  );
});

const Transcript = ({ events, id, question, heading, autoPlay = false, limit = 40, techniques = false }) => {
  const { steps: all, duration } = useMemo(() => transcriptOf(events), [events]);
  const [shownCount, setShownCount] = useState(limit);
  const steps = useMemo(() => all.slice(0, shownCount), [all, shownCount]);
  const total = steps.at(-1)?.at ?? 0;
  const whole = steps.length === all.length;
  const playable = total >= SHORTEST;
  const pace = Math.max(1, total / LONGEST);

  const [playing, setPlaying] = useState(() => autoPlay && playable && !played.has(id) && !still());
  // How far it has come, in the attacker's time. Kept out of state: it changes
  // sixty times a second, and React only needs to know which step it is on.
  const at = useRef(playing ? 0 : total);
  const [reached, setReached] = useState(() => (playing ? 1 : steps.length));
  // What the bar and the clock are first drawn with. It never changes, because
  // React would write it over what show() has put there: Pause used to send
  // both to the end.
  const [opening] = useState(() => (playing ? { at: 0, share: 0 } : { at: total, share: 1 }));
  const trackRef = useRef(null);
  const clockRef = useRef(null);

  const show = useCallback(
    (ms) => {
      at.current = Math.min(ms, total);
      trackRef.current?.style.setProperty("--at", total ? at.current / total : 1);
      if (clockRef.current) clockRef.current.textContent = clockText(at.current);
      setReached(steps.filter((s) => s.at <= at.current).length);
    },
    [steps, total]
  );

  // With more steps on show, the same moment is another share of the whole.
  useLayoutEffect(() => {
    trackRef.current?.style.setProperty("--at", total ? Math.min(1, at.current / total) : 1);
    if (clockRef.current) clockRef.current.textContent = clockText(at.current);
  }, [total]);

  useEffect(() => {
    if (!playing) return undefined;
    played.add(id);
    let frame;
    let last = null;
    const tick = (now) => {
      if (last != null) show(at.current + (now - last) * pace);
      last = now;
      if (at.current >= total) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, show, pace, total, id]);

  if (steps.length === 0) return <p className="py-7 text-fg-muted">Nothing is stored about this visit.</p>;

  const done = reached >= steps.length;
  const toggle = () => {
    if (playing) return setPlaying(false);
    if (done) show(0);
    return setPlaying(true);
  };
  // Moments too close to tell apart share a dot, the later one giving way.
  const dots = [];
  for (const s of steps) if (dots.length === 0 || s.at - dots.at(-1).at > total * 0.03) dots.push(s);

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 md:gap-x-8">
        <div className={cx("min-w-0 self-center text-question font-medium text-honey", !playable && "col-span-2")}>{question}</div>
        {playable && (
          <Button
            onClick={toggle}
            // On a phone it sits at the end of the question's line, as text.
            className="max-md:min-h-11 max-md:border-0 max-md:px-0 max-md:text-base max-md:underline max-md:decoration-data max-md:underline-offset-4 md:row-span-2 md:min-w-[5.6rem] md:self-end"
          >
            {playing ? "Pause" : done ? "Replay" : "Play"}
          </Button>
        )}
        <div className={cx("col-span-2 min-w-0", playable && "md:col-span-1")}>{heading}</div>
      </div>

      {playable && (
        <div className="relative mt-2.5 h-12 md:h-[54px]" ref={trackRef} style={{ "--at": opening.share }}>
          <div className="absolute inset-x-0 top-[15px] h-0.5 bg-line" />
          <div className="absolute inset-x-0 top-[15px] h-0.5 origin-left bg-honey [transform:scaleX(var(--at))]" />
          {dots.map((s, i) => {
            const reachedDot = s.id < (steps[reached - 1]?.id ?? -1) + 1;
            const end = i > 0 && s.at === total;
            return (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to ${stamp(s.at)}`}
                onClick={() => {
                  setPlaying(false);
                  show(s.at);
                }}
                style={{ left: `${(s.at / total) * 100}%` }}
                className={cx(
                  "absolute top-0 flex h-8 w-7 items-center",
                  i === 0 ? "justify-start" : end ? "-translate-x-full justify-end" : "-translate-x-1/2 justify-center"
                )}
              >
                <span
                  className={cx(
                    "block h-3 w-3 rounded-full border-2 transition-colors",
                    reachedDot ? "border-honey bg-honey" : "border-line-strong bg-canvas"
                  )}
                />
              </button>
            );
          })}
          <p className="absolute inset-x-0 top-7 flex justify-between text-2xs tabular-nums text-fg-subtle md:top-[31px]" aria-hidden="true">
            <span>
              <span ref={clockRef}>{clockText(opening.at)}</span>
              {whole ? ` of ${seconds(duration)} seconds` : " seconds in"}
            </span>
            <span>{pace > 1 ? `at ${Math.round(pace)} times the bot's speed` : "at the bot's own speed"}</span>
          </p>
        </div>
      )}

      <ol className="mt-1 [&>li:last-child]:border-b-0">
        {steps.map((s, i) => (
          <Step key={s.id} step={s} on={i < reached} now={!done && s.at === steps[reached - 1]?.at && i < reached} techniques={techniques} />
        ))}
      </ol>
      {!whole && (
        <div className="mt-4">
          <Button
            onClick={() => {
              setPlaying(false);
              setShownCount((n) => n + 100);
              setReached(all.length);
              at.current = all[Math.min(shownCount + 100, all.length) - 1].at;
            }}
          >
            Show {formatNumber(Math.min(100, all.length - steps.length))} more of {formatNumber(all.length)} steps
          </Button>
        </div>
      )}
    </div>
  );
};

export default memo(Transcript);
