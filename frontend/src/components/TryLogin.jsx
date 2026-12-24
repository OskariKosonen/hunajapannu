import { memo, useId, useState } from "react";
import Panel from "./ui/Panel";
import Button from "./ui/Button";
import { formatNumber } from "../lib/format";
import { lookupPassword } from "../lib/passwords";

/**
 * The first step of every attack: guessing the login.
 *
 * Any password a bot has tried here opens the simulated machine, so a guess is
 * right when it is one the bots would make. That is this page's own rule, not
 * the honeypot's, and the page says so.
 *
 * The password goes through the k-anonymous lookup of PasswordCheck and is
 * dropped as soon as it has been answered.
 */

const FIELD =
  "h-10 w-full rounded-md border border-line bg-surface-2 px-3 font-mono text-[16px] text-fg placeholder:font-sans placeholder:text-fg-subtle focus:border-accent/60 focus:outline-none sm:h-9 sm:text-sm";
const PLAIN = { autoCorrect: "off", autoCapitalize: "off", spellCheck: "false" };

const TryLogin = ({ passwordEndpoint, creds, rows = 5, loading, onLogin, className = "" }) => {
  const id = useId();
  const [username, setUsername] = useState("root");
  const [password, setPassword] = useState("");
  const [state, setState] = useState({ status: "idle" });

  const attempt = async (user, guess) => {
    if (!user || !guess || state.status === "checking") return;
    setState({ status: "checking" });
    try {
      const { hit } = await lookupPassword(passwordEndpoint, guess);
      if (hit) {
        onLogin({ username: user, attempts: Number(hit.attempts), pairs: Number(hit.pairs) });
        return;
      }
      setPassword("");
      setState((s) => ({ status: "denied", tries: (s.tries ?? 0) + 1 }));
    } catch {
      // An unreachable API is not a reason to shut the door on a visitor.
      onLogin({ username: user, attempts: null, pairs: null });
    }
  };

  return (
    <Panel title="Log in" description="Guess a username and a password, the way bots do." className={className}>
      <form
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          attempt(username.trim(), password);
        }}
      >
        <div>
          <label htmlFor={`${id}-user`} className="mb-1 block text-xs text-fg-muted">
            Username
          </label>
          <input
            id={`${id}-user`}
            className={FIELD}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={32}
            autoComplete="off"
            {...PLAIN}
          />
        </div>
        <div>
          <label htmlFor={`${id}-pass`} className="mb-1 block text-xs text-fg-muted">
            Password
          </label>
          {/* Plain text on purpose: a made-up guess is easier to make when it
              can be seen, and a masked field invites a real one. */}
          <input
            id={`${id}-pass`}
            className={FIELD}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={128}
            autoComplete="off"
            placeholder="a guess, not one of yours"
            {...PLAIN}
          />
        </div>
        <Button type="submit" variant="primary" size="md" disabled={!username.trim() || !password || state.status === "checking"}>
          Log in
        </Button>
      </form>

      {/* Always there, so an answer does not push the buttons below it. */}
      <p role="status" className="mt-3 min-h-[2.5rem] text-sm text-fg-muted sm:min-h-[1.25rem]">
        {state.status === "checking" && "Checking how often bots have tried it…"}
        {state.status === "denied" && (
          <>
            <span className="text-danger">Permission denied.</span> No bot has tried that password here
            {state.tries > 1 ? " either" : ""}. This copy opens for any password they have tried.
          </>
        )}
      </p>

      {(loading || creds.length > 0) && (
        <div className="mt-3">
          <h3 className="text-sm text-fg-muted">What bots try most</h3>
          <ul className="mt-2 grid gap-1.5" aria-busy={loading && !creds.length}>
            {!creds.length &&
              Array.from({ length: rows }, (_, i) => (
                <li key={i} className="h-10 animate-pulse rounded-md bg-surface-2" />
              ))}
            {creds.map((c) => (
              <li key={`${c.username}/${c.password}`}>
                <button
                  type="button"
                  disabled={state.status === "checking"}
                  onClick={() => {
                    setUsername(c.username);
                    setPassword(c.password);
                    attempt(c.username, c.password);
                  }}
                  className="flex h-10 w-full items-center justify-between gap-3 rounded-md border border-line bg-surface-2 px-3 text-left transition-colors hover:border-line-strong hover:bg-surface-3"
                >
                  <span className="min-w-0 truncate font-mono text-[0.8125rem] text-fg">
                    {c.username}
                    <span className="text-fg-subtle"> / </span>
                    {c.password}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{formatNumber(c.total)} tries</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
};

export default memo(TryLogin);
