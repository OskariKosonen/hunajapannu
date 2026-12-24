import { memo, useId, useState } from "react";
import Button from "./ui/Button";
import IpLink from "./ui/IpLink";
import { ErrorNotice } from "./ui/states";
import { useIpProfile, noProfileMessage } from "../hooks/useIpProfile";
import { attackerStory } from "../lib/attackerStory";
import { formatDate } from "../lib/format";
import { cx } from "../lib/cx";

/**
 * "Is this address in my logs a known attacker?"
 *
 * For someone who found an address in their own logs. The answer is given
 * here, in place: most addresses people check have never been seen, and
 * opening a page to say so would be a lot of motion for a no.
 */

const Answer = ({ text }) => {
  const { ip, state, profile, error } = useIpProfile(text);

  if (state === "loading") return <p className="text-fg-subtle">Looking…</p>;
  if (state === "error") return <ErrorNotice>Lookup failed: {error}</ErrorNotice>;
  if (profile) {
    return (
      <>
        <p>{attackerStory(profile)}</p>
        <p className="mt-1.5 text-fg-muted">
          {profile.last_seen ? `Last seen ${formatDate(profile.last_seen)}. ` : ""}
          <IpLink ip={ip} className="inline-flex min-h-8 items-center">
            Everything it did
          </IpLink>
        </p>
      </>
    );
  }
  const { title, text: detail } = noProfileMessage(state, ip);
  return (
    <>
      <p>{title}</p>
      <p className="mt-1 text-fg-muted">{detail}</p>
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
  // Follows the address bar, on Back for one, without the field being another
  // field: that would drop the keyboard's place in the page.
  const [followed, setFollowed] = useState(value);
  if (value !== followed) {
    setFollowed(value);
    setText(value);
  }

  return (
    <div className={className}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onCheck(text.trim());
        }}
        className="flex max-w-xl items-end gap-4"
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
          className="mono h-12 min-w-0 flex-1 border-b-[1.5px] border-line-strong bg-transparent !text-base text-fg placeholder:text-fg-subtle focus:border-honey focus:outline-none"
        />
        <Button type="submit" size="md" disabled={!text.trim()}>
          Check
        </Button>
      </form>
      {/* Always present, so a screen reader hears the answer when it lands. */}
      <div role="status" className={cx("mt-5 max-w-[44em]", value && "min-h-[10em] sm:min-h-[5.5em]")}>
        {value && <Answer key={value} text={value} />}
      </div>
    </div>
  );
};

export default memo(IpCheck);
