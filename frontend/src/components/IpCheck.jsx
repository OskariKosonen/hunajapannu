import { memo, useId, useState } from "react";
import Panel from "./ui/Panel";
import Button from "./ui/Button";
import { ErrorNotice } from "./ui/states";
import { useIpProfile, noProfileMessage } from "../hooks/useIpProfile";
import { useOpenIp } from "../hooks/useIpLink";
import { attackerStory } from "../lib/attackerStory";
import { formatDate } from "../lib/format";

/**
 * "Is this address in my logs a known attacker?"
 *
 * For someone who found an address in their own logs. The answer is given
 * here, in place: most addresses people check have never been seen, and
 * opening a drawer to say so would be a lot of motion for a no.
 */

const Answer = ({ text }) => {
  const { ip, state, profile, error } = useIpProfile(text);
  const openIp = useOpenIp();

  if (state === "loading") return <p className="text-sm text-fg-subtle">Looking…</p>;
  if (state === "error") return <ErrorNotice>Lookup failed: {error}</ErrorNotice>;
  if (profile) {
    return (
      <>
        <p className="text-sm text-fg">{attackerStory(profile)}</p>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-fg-subtle">
            {profile.last_seen ? `Last seen ${formatDate(profile.last_seen)}.` : ""}
          </span>
          <Button onClick={() => openIp?.(ip)}>Open its profile</Button>
        </div>
      </>
    );
  }
  const { title, text: detail } = noProfileMessage(state, ip);
  return (
    <>
      <p className="text-sm text-fg">{title}</p>
      <p className="mt-1 text-sm text-fg-muted">{detail}</p>
    </>
  );
};

/**
 * @param {string} value     The address last checked, from the URL.
 * @param {function} onCheck Called with what was typed when it is submitted.
 */
const IpCheck = ({ value, onCheck, className = "" }) => {
  const inputId = useId();
  const [text, setText] = useState(value);

  return (
    <Panel
      title="Check an address"
      description="Found an IP address in your own logs? See whether it has been here."
      className={className}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCheck(text.trim());
        }}
        className="flex gap-2"
      >
        <label htmlFor={inputId} className="sr-only">
          IP address to check
        </label>
        <input
          id={inputId}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="203.0.113.7"
          maxLength={80}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
          className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-3 font-mono text-sm text-fg placeholder:text-fg-subtle focus:border-accent/60 focus:outline-none"
        />
        <Button type="submit" variant="primary" size="md" disabled={!text.trim()}>
          Check
        </Button>
      </form>
      {/* Always present, so a screen reader hears the answer when it lands. */}
      <div role="status">
        {value && (
          <div className="mt-3 border-t border-line pt-3">
            <Answer key={value} text={value} />
          </div>
        )}
      </div>
    </Panel>
  );
};

export default memo(IpCheck);
