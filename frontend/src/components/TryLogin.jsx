import { memo, useId, useState } from "react";
import Button from "./ui/Button";
import { ErrorNotice, Skeleton } from "./ui/states";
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

const PLAIN = { autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: "false" };

const Field = ({ label, className = "", ...rest }) => {
  const id = useId();
  return (
    <div className={`min-w-0 border-b-[1.5px] border-line-strong focus-within:border-honey ${className}`}>
      <label htmlFor={id} className="block text-sm text-fg-muted">
        {label}
      </label>
      <input
        id={id}
        {...PLAIN}
        {...rest}
        className="mono h-12 w-full bg-transparent text-lg text-fg placeholder:font-sans placeholder:text-base placeholder:text-fg-subtle focus:outline-none md:text-xl"
      />
    </div>
  );
};

const TryLogin = ({ passwordEndpoint, credsApi, rows = 5, onLogin }) => {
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
    <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-[clamp(48px,7vw,112px)] gap-y-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div>
        <form
          className="flex flex-wrap items-end gap-x-5 gap-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (username.trim() && password) attempt(username.trim(), password);
            // Whichever is still empty.
            else e.currentTarget.querySelector(username.trim() ? "[name=password]" : "[name=username]")?.focus();
          }}
        >
          <Field label="Username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={32} className="flex-[1_1_7rem]" />
          {/* Plain text on purpose: a made-up guess is easier to make when it
              can be seen, and a masked field invites a real one. */}
          <Field
            label="Password"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={128}
            placeholder="a guess, not one of yours"
            enterKeyHint="go"
            className="flex-[2_1_13rem]"
          />
          <Button type="submit" variant="primary" size="md" disabled={state.status === "checking"}>
            Log in
          </Button>
        </form>

        {/* Always there, so an answer does not push anything below it. */}
        <p role="status" className="mt-4 min-h-[69px] text-sm text-fg-muted sm:min-h-[46px]">
          {state.status === "checking" && "Checking how often bots have tried it…"}
          {state.status === "denied" && (
            <>
              <span className="text-fg">Permission denied.</span> No bot has tried that password here
              {state.tries > 1 ? " either" : ""}. This copy opens for any password they have tried.
            </>
          )}
        </p>
      </div>

      <div>
        <h3 className="text-sm text-fg-muted">Or take one of the logins bots try most</h3>
        {credsApi.rows.length > 0 ? (
          <ul className="mt-1">
            {credsApi.rows.slice(0, rows).map((c) => (
              <li key={`${c.username}/${c.password}`} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  disabled={state.status === "checking"}
                  onClick={() => {
                    setUsername(c.username);
                    setPassword(c.password);
                    attempt(c.username, c.password);
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-4 text-left transition-colors hover:text-honey"
                >
                  <span className="mono link min-w-0 truncate">
                    {c.username} / {c.password}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-fg-muted">{formatNumber(c.total)} times</span>
                </button>
              </li>
            ))}
          </ul>
        ) : credsApi.error ? (
          <ErrorNotice className="mt-3">Could not load them: {credsApi.error}</ErrorNotice>
        ) : (
          <Skeleton rows={rows} rowClassName="h-[45px]" className="mt-1" />
        )}
      </div>
    </div>
  );
};

export default memo(TryLogin);
