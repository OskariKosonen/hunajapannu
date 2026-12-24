import { memo, useEffect, useMemo, useRef, useState } from "react";
import TryLogin from "../components/TryLogin";
import TryShell from "../components/TryShell";
import TryRecap from "../components/TryRecap";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, buildUrl } from "../hooks/useApi";
import { useCatalogue } from "../hooks/useCatalogue";
import { API, PAGE_SIZE } from "../lib/api";
import { PREFIX_LENGTH } from "../lib/passwords";
import { describeCommand } from "../lib/explain";
import { createMachine, promptOf, run } from "../lib/shell/run";
import { compileTechniques, techniquesIn } from "../lib/shell/guide";
import { lookupCommand } from "../lib/shell/lookup";

/**
 * The visitor plays the attacker: log in, look around, fetch something, leave.
 *
 * Everything the machine does happens in lib/shell, in this page. This view
 * holds the session and asks the API one question per command, how often bots
 * have run it. The three stages are not in the query string: a link to the
 * middle of somebody's session would open on a machine that no longer exists.
 */

// The suggestions with a count, and no more: the rest is multi-kilobyte
// scripts nobody types.
const COMMAND_ROWS = PAGE_SIZE.COMMANDS;
// The overview's own request, so on the usual way here it is already cached.
const CRED_ROWS = PAGE_SIZE.PREVIEW;

const TryView = ({ onOpenSession, onNavigate }) => {
  const { techniques, byId } = useCatalogue();
  const [login, setLogin] = useState(null);
  const [machine, setMachine] = useState(null);
  const [entries, setEntries] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [finished, setFinished] = useState(false);
  const nextId = useRef(0);
  const recapRef = useRef(null);
  // Answers by command, so repeating one does not ask again.
  const answers = useRef(new Map());

  const credsApi = useApi(buildUrl(API.CREDENTIALS, { limit: CRED_ROWS }), { enabled: !machine });
  const commandsApi = useApi(buildUrl(API.COMMANDS, { limit: COMMAND_ROWS }));
  const featuredApi = useApi(API.FEATURED_SESSION, { enabled: finished });

  const compiled = useMemo(() => compileTechniques(techniques), [techniques]);

  const start = (result) => {
    setLogin(result);
    setMachine(createMachine(result.username, Date.now()));
  };

  const restart = () => {
    setLogin(null);
    setMachine(null);
    setEntries([]);
    setPrograms([]);
    setFinished(false);
  };

  const ask = (line, used) => {
    const known = answers.current.get(line);
    if (known) return known;
    const answer = lookupCommand(API.COMMAND_LOOKUP, line, used).catch(() => {
      answers.current.delete(line);
      return null;
    });
    answers.current.set(line, answer);
    return answer;
  };

  const onRun = (line) => {
    const result = run(machine, line, Date.now());
    const id = nextId.current++;
    const entry = {
      id,
      prompt: promptOf(machine),
      line,
      output: result.output,
      meaning: describeCommand(line),
      tags: techniquesIn(line, compiled),
      found: undefined,
    };
    setMachine(result.state);
    setEntries((all) => [...all, entry]);
    setPrograms((all) => [...new Set([...all, ...result.programs])]);
    if (result.exited) setFinished(true);
    ask(line, result.programs).then((found) =>
      setEntries((all) => all.map((e) => (e.id === id ? { ...e, found } : e)))
    );
  };

  useEffect(() => {
    if (!finished) return;
    window.scrollTo({ top: 0 });
    recapRef.current?.focus({ preventScroll: true });
  }, [finished]);

  return (
    <div className="space-y-4">
      <section aria-labelledby="try-title" className="pt-1">
        <h2 id="try-title" className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">
          Try it yourself
        </h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-fg-muted sm:text-base sm:leading-relaxed">
          Log in to a made-up server and run what the bots run. After every step you see how often they have done the
          same on the real honeypot.
        </p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-fg-muted">
          <span className="font-medium text-fg">This is a simulation inside this page.</span> Nothing you type runs
          anywhere, and wget and curl download nothing. To count, the page sends the first {PREFIX_LENGTH} characters of
          your password&apos;s SHA-256 hash, a hash of each command, and the name of the program if the simulated shell
          knows it. The password, the username and the commands themselves are not sent.
        </p>
      </section>

      {!machine && (
        <ErrorBoundary name="Log in">
          <TryLogin passwordEndpoint={API.PASSWORD_RANGE} creds={credsApi.rows} rows={CRED_ROWS} loading={credsApi.loading} onLogin={start} className="max-w-3xl" />
        </ErrorBoundary>
      )}
      {machine && !finished && (
        <ErrorBoundary name="Simulated shell">
          <TryShell
            machine={machine}
            login={login}
            entries={entries}
            commandRows={commandsApi.rows}
            onRun={onRun}
            onFinish={() => setFinished(true)}
          />
        </ErrorBoundary>
      )}
      {finished && (
        <ErrorBoundary name="What you did">
          <TryRecap
            panelRef={recapRef}
            // Leaving is how a session ends, not one of its steps.
            entries={entries.filter((e) => !/^(?:exit|logout)$/.test(e.line))}
            programs={programs}
            login={login}
            mitreById={byId}
            featured={featuredApi.raw}
            onOpenSession={onOpenSession}
            onNavigate={onNavigate}
            onRestart={restart}
          />
        </ErrorBoundary>
      )}
    </div>
  );
};

export default memo(TryView);
