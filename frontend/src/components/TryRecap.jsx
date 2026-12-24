import { memo, useMemo } from "react";
import { TryTranscript } from "./TryShell";
import Button from "./ui/Button";
import IpLink from "./ui/IpLink";
import PageLink from "./ui/PageLink";
import { buttonClass } from "./ui/buttonClass";
import { formatDuration, formatNumber } from "../lib/format";
import { summariseSession } from "../lib/explain";
import { inCommon, recap } from "../lib/shell/guide";
import { techniqueInfo } from "../lib/techniqueNames";

/**
 * What the visitor did, set against what bots do, and then a real visit to
 * open. The simulated part ends here and says so: the second half is the
 * genuine article.
 */

const and = (items) =>
  items.map((item, i) => (
    <span key={item}>
      {i > 0 && (i === items.length - 1 ? " and " : ", ")}
      <span className="mono text-fg">{item}</span>
    </span>
  ));

const opening = ({ steps, shared, lookedUp }, login) => {
  const door =
    login.attempts == null
      ? "You logged in"
      : `You got in with a password bots have tried ${login.attempts === 1 ? "once" : `${formatNumber(login.attempts)} times`}`;
  if (!steps.length) return `${door} and ran nothing.`;
  const ran = `${door} and ran ${steps.length === 1 ? "one command" : `${steps.length} different commands`}.`;
  if (!lookedUp) return ran;
  if (steps.length === 1) return `${ran} ${shared ? "Bots have run it here too." : "No bot has run it here."}`;
  const count = shared === 0 ? "None" : shared === steps.length ? "All" : formatNumber(shared);
  return `${ran} ${count} of them ${shared === 1 ? "has" : "have"} also been run by bots here, word for word or with another address.`;
};

const H2 = "text-h2 font-medium focus:outline-none";

const TryRecap = ({ headingRef, visit, featured, onRestart }) => {
  const { login, programs } = visit;
  // Leaving is how a visit ends, not one of its steps.
  const result = useMemo(() => recap(visit.entries.filter((e) => !/^(?:exit|logout)$/.test(e.line))), [visit.entries]);
  const session = featured?.session;
  const events = useMemo(() => featured?.events ?? [], [featured]);
  const summary = useMemo(() => summariseSession(events), [events]);
  const common = useMemo(() => inCommon(programs, events), [programs, events]);

  return (
    <>
      <TryTranscript visit={visit} done />

      <div className="mt-[clamp(56px,6vw,88px)] grid gap-x-[clamp(48px,7vw,112px)] gap-y-16 md:grid-cols-2">
        <section aria-labelledby="what-you-did">
          <h2 id="what-you-did" ref={headingRef} tabIndex={-1} className={H2}>
            What you did
          </h2>
          <p className="mt-5 max-w-[36em] text-lede text-fg-muted">{opening(result, login)}</p>
          {result.techniques.length > 0 && (
            <>
              <p className="mt-5 text-sm text-fg-subtle">Techniques in it, by their MITRE ATT&amp;CK codes</p>
              <ul className="mt-1.5">
                {result.techniques.map((id) => (
                  <li key={id}>
                    <PageLink to="inside" params={{ tag: id }} hash="techniques" className="inline-block py-1">
                      {techniqueInfo(id).name}
                    </PageLink>{" "}
                    <span className="text-2xs text-fg-subtle">{id}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Button onClick={onRestart} size="md" className="mt-7">
            Start again
          </Button>
        </section>

        <section aria-labelledby="a-real-one">
          <h2 id="a-real-one" className={H2}>
            Now a real one
          </h2>
          <p className="mt-5 max-w-[36em] text-lede text-fg-muted">
            {session ? (
              <>
                {summary ?? "This visit was recorded on the honeypot in the past week."}{" "}
                {session.duration_ms > 0 && `It took ${formatDuration(session.duration_ms)}, and yours ${formatDuration(visit.finishedAt)}.`}
                {common.length > 0 && <> Like you, it used {and(common)}.</>}
              </>
            ) : (
              "Every command under What they do was run on the honeypot by somebody else."
            )}
          </p>
          <p className="mt-7">
            {session ? (
              <IpLink ip={session.src_ip} session={session.session_id} className={buttonClass({ variant: "primary", size: "md", className: "!no-underline" })}>
                Open the recorded visit
              </IpLink>
            ) : (
              <PageLink to="inside" hash="commands" plain className={buttonClass({ variant: "primary", size: "md" })}>
                See what they do
              </PageLink>
            )}
          </p>
        </section>
      </div>
    </>
  );
};

export default memo(TryRecap);
