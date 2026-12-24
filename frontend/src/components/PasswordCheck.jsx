import { memo, useEffect, useId, useRef, useState } from "react";
import Button from "./ui/Button";
import { ErrorNotice } from "./ui/states";
import { formatNumber } from "../lib/format";
import { PREFIX_LENGTH, lookupPassword, sha256Hex } from "../lib/passwords";

/**
 * "Have they tried your password?"
 *
 * Uses the k-anonymity model Have I Been Pwned uses: the password is hashed
 * with SHA-256 in the browser, and only the first few hex characters of that
 * hash are sent. The API answers with every stored hash sharing that prefix,
 * and the match is found here, locally. The password itself never crosses the
 * network, so this cannot become a credential-harvesting form even by
 * accident — which matters, because a box on a security site inviting you to
 * type a password is exactly the shape of a phishing page.
 *
 * Three characters, not HIBP's five. The prefix length has to be sized to the
 * corpus: HIBP holds ~850M hashes, so 5 chars leaves ~800 candidates per
 * lookup. This honeypot holds ~134k distinct passwords, where 5 chars returned
 * exactly one hash — the caller's own — so there was no anonymity set at all.
 * 3 chars gives 4,096 buckets, measured at ~33 candidates per lookup against
 * production.
 *
 * What is sent is shown as it is typed, next to the claim, so nobody has to
 * take the claim on trust. The rest of the hash is only dots: it stays here,
 * and on the screen it would do nothing but look like something to copy.
 *
 * The number of candidates is reported after the check from the actual
 * response rather than hardcoded, so the claim stays checkable as the corpus
 * grows. The caveats are deliberate and stay.
 */

// For those who, sensibly, will not type one of their own.
const EXAMPLES = ["123456", "qwerty", "letmein"];
const HASH_LENGTH = 64;

/** The part of the hash that would be sent for what is in the field. */
function usePrefix(value) {
  const [state, setState] = useState({ value: "", prefix: "" });
  useEffect(() => {
    if (!value) return undefined;
    let current = true;
    sha256Hex(value)
      .then((hash) => current && setState({ value, prefix: hash.slice(0, PREFIX_LENGTH) }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [value]);
  return value && state.value === value ? state.prefix : "";
}

const Result = ({ state }) => {
  if (state.status === "error") {
    return (
      <div role="alert">
        <ErrorNotice>{state.message}</ErrorNotice>
      </div>
    );
  }
  if (state.status !== "done") return null;
  const { hit } = state;
  return (
    <>
      <p className="text-2xl font-medium">
        {hit ? `Yes. Seen ${hit.attempts === 1 ? "once" : `${formatNumber(hit.attempts)} times`}.` : "No bot has tried it here."}
      </p>
      <p className="mt-1.5 max-w-[36em] text-fg-muted">
        {hit ? (
          <>
            Tried with {hit.pairs === 1 ? "one username" : `${formatNumber(hit.pairs)} different usernames`}
            {hit.usernames?.length > 0 && (
              <>
                {hit.pairs === 1 ? ", " : ", including "}
                {hit.usernames.map((u, i) => (
                  <span key={u}>
                    {i > 0 && ", "}
                    <span className="mono text-fg [overflow-wrap:anywhere]">{u || "(none)"}</span>
                  </span>
                ))}
              </>
            )}
            .
          </>
        ) : (
          "This only covers what bots have tried on this one honeypot. It says nothing about whether the password is strong or has leaked somewhere else."
        )}
      </p>
    </>
  );
};

const PasswordCheck = ({ endpoint, className = "" }) => {
  const inputId = useId();
  const inputRef = useRef(null);
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const [state, setState] = useState({ status: "idle" });
  const prefix = usePrefix(value);
  // Only the latest lookup may answer. An earlier one would otherwise put its
  // "Yes. Seen 42 times." under a password it was not about.
  const latest = useRef(0);

  const check = async (password) => {
    if (!password) return;
    const mine = ++latest.current;
    const settle = (next) => latest.current === mine && setState(next);
    setState({ status: "checking" });
    try {
      const { prefix: sent, candidates, hit } = await lookupPassword(endpoint, password);
      settle({ status: "done", prefix: sent, candidates, hit });
    } catch (err) {
      settle({ status: "error", message: err.message || "Lookup failed" });
    }
  };

  return (
    <div className={`grid gap-x-[clamp(48px,7vw,112px)] gap-y-9 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] ${className}`}>
      <div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value) check(value);
            else inputRef.current?.focus();
          }}
          className="flex flex-wrap items-end gap-x-5 gap-y-4"
        >
          <div className="relative min-w-0 flex-[1_1_15rem] border-b-[1.5px] border-line-strong focus-within:border-honey">
            <label htmlFor={inputId} className="block text-sm text-fg-muted">
              Password to check
            </label>
            <input
              id={inputId}
              ref={inputRef}
              placeholder="e.g. 123456"
              type={reveal ? "text" : "password"}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                latest.current += 1;
                setState({ status: "idle" });
              }}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              enterKeyHint="go"
              className="mono h-14 w-full bg-transparent pr-14 text-2xl text-fg placeholder:text-fg-subtle focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setReveal((r) => !r)}
              aria-pressed={reveal}
              className="absolute bottom-1.5 right-0 min-h-11 px-1 text-sm text-fg-muted hover:text-honey"
            >
              {reveal ? "Hide" : "Show"}
            </button>
          </div>
          <Button type="submit" variant="primary" size="md" disabled={state.status === "checking"} className="min-w-[7rem]">
            Check
          </Button>
        </form>

        <p className="mt-3 flex flex-wrap items-center gap-x-5 text-sm text-fg-muted">
          <span>Or one of these:</span>
          {EXAMPLES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setValue(p);
                // Nobody's secret, and seeing it is the point.
                setReveal(true);
                check(p);
              }}
              className="mono link min-h-11 text-fg nav:min-h-9"
            >
              {p}
            </button>
          ))}
        </p>

        <p className="mt-2 max-w-[36em] text-sm text-fg-muted">
          All the same, don&apos;t type a password you currently use, here or on any other site.
        </p>

        {/* As tall as its answer, so that nothing below moves for it. */}
        <div role="status" className="mt-7 min-h-[8rem] sm:min-h-[6.5rem]">
          {state.status === "checking" ? <p className="text-fg-muted">Checking…</p> : <Result state={state} />}
        </div>
      </div>

      <div className="text-sm text-fg-muted">
        <p className="text-lg font-medium text-fg">Your password never leaves this page.</p>
        <p className="mono mt-4 text-lg [overflow-wrap:anywhere]" aria-hidden="true">
          <span className="text-honey">{prefix || "_".repeat(PREFIX_LENGTH)}</span>
          <span className="text-fg-subtle">{"·".repeat(HASH_LENGTH - PREFIX_LENGTH)}</span>
        </p>
        <p className="mt-1 min-h-[23px]">
          {prefix ? (
            <>
              This is sent: <span className="mono text-honey">{prefix}</span>. The other {HASH_LENGTH - PREFIX_LENGTH} characters stay here.
            </>
          ) : (
            `Of the ${HASH_LENGTH} characters it is turned into, ${PREFIX_LENGTH} are sent.`
          )}
        </p>
        <p className="mt-4">
          It is hashed here with SHA-256 and only the first {PREFIX_LENGTH} characters of the hash are sent. That is one of{" "}
          {formatNumber(16 ** PREFIX_LENGTH)} buckets, each shared by dozens of captured passwords, so the server cannot tell which one
          you asked about.
        </p>
        <p className="mt-3 min-h-[46px]">
          {state.status === "done" && (
            <>
              Sent <span className="mono text-fg">{state.prefix}</span>. The server answered with {formatNumber(state.candidates)}{" "}
              {state.candidates === 1 ? "hash" : "hashes"} that start with it, and yours was looked for among them here.
            </>
          )}
        </p>
      </div>
    </div>
  );
};

export default memo(PasswordCheck);
