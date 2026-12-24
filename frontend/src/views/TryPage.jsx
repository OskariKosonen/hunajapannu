import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import TryLogin from "../components/TryLogin";
import TryRecap from "../components/TryRecap";
import TryShell from "../components/TryShell";
import ErrorBoundary from "../components/common/ErrorBoundary";
import PageHeading from "../components/ui/PageHeading";
import { useApi, buildUrl } from "../hooks/useApi";
import { useCatalogue } from "../hooks/useCatalogue";
import { useVisit } from "../hooks/useVisit";
import { API, PAGE_SIZE } from "../lib/api";
import { pageById } from "../lib/pages";
import { PREFIX_LENGTH } from "../lib/passwords";
import { compileTechniques } from "../lib/shell/guide";
import { finish, logIn, runLine, startOver } from "../lib/shell/visit";

/**
 * The visitor plays the attacker: log in, look around, fetch something, leave.
 *
 * Everything the machine does happens in lib/shell, in this page. The API is
 * asked one question per command, how often bots have run it. The visit is
 * kept in lib/shell/visit.js, so leaving the page and coming back resumes it.
 * It is not in the query string: a link to the middle of somebody's visit
 * would open on a machine that no longer exists.
 */

const LOGINS = PAGE_SIZE.PREVIEW;

const TryPage = () => {
  const { techniques } = useCatalogue();
  const visit = useVisit();
  const { login, finishedAt } = visit;
  const stage = !login ? "login" : finishedAt == null ? "shell" : "recap";

  // The front page's own request, so on the usual way here it is answered.
  const credsApi = useApi(stage === "login" ? buildUrl(API.CREDENTIALS, { limit: LOGINS }) : null);
  // The suggestions with a count, and no more: the rest is multi-kilobyte
  // scripts nobody types.
  const commandsApi = useApi(buildUrl(API.COMMANDS, { limit: PAGE_SIZE.COMMANDS }));
  const featuredApi = useApi(stage === "recap" ? API.FEATURED_SESSION : null);
  const compiled = useMemo(() => compileTechniques(techniques), [techniques]);

  // Logged in just now, as opposed to coming back to a visit under way.
  const [arrived, setArrived] = useState(false);

  // What had the focus goes away with its stage. On coming back the stage has
  // not changed, and the page's own heading has the focus as usual.
  const stageRef = useRef(stage);
  const headingRef = useRef(null);
  useLayoutEffect(() => {
    if (stageRef.current === stage) return;
    stageRef.current = stage;
    if (stage === "shell") return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }, [stage]);

  return (
    <>
      <PageHeading question={pageById("try").question} answer="Log in to a made-up server and run what the bots run.">
        <p className="mt-5 max-w-[40em] text-lede text-fg-muted">
          <span className="text-fg">This is a simulation inside this page.</span> Nothing you type runs anywhere, and wget and curl
          download nothing. After every step you see how often bots have done the same on the real honeypot.
        </p>
      </PageHeading>

      <div className="mt-[clamp(36px,4vw,56px)]">
        {stage === "login" && (
          <ErrorBoundary name="Log in">
            <h2 ref={headingRef} tabIndex={-1} className="text-h2 font-medium focus:outline-none">
              Log in
            </h2>
            <p className="mt-2 text-fg-muted">Guess a username and a password, the way bots do.</p>
            <TryLogin
              passwordEndpoint={API.PASSWORD_RANGE}
              credsApi={credsApi}
              rows={LOGINS}
              onLogin={(result) => {
                setArrived(true);
                logIn(result);
              }}
            />
          </ErrorBoundary>
        )}
        {stage === "shell" && (
          <ErrorBoundary name="Simulated shell">
            <TryShell visit={visit} arrived={arrived} commandRows={commandsApi.rows} onRun={(line) => runLine(line, compiled)} onFinish={finish} />
          </ErrorBoundary>
        )}
        {stage === "recap" && (
          <ErrorBoundary name="What you did">
            <TryRecap headingRef={headingRef} visit={visit} featured={featuredApi.raw} onRestart={startOver} />
          </ErrorBoundary>
        )}
      </div>

      <p className="mt-14 max-w-[52em] text-sm text-fg-muted">
        To count, the page sends the first {PREFIX_LENGTH} characters of your password&apos;s SHA-256 hash, a hash of each command, and the
        name of the program if the simulated shell knows it. The password, the username and the commands themselves are not sent.
      </p>
    </>
  );
};

export default memo(TryPage);
