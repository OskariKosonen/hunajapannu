import { hrefFor, replaceAndTell } from "../../lib/nav";
import { isPlainClick } from "./plainClick";
import { cx } from "../../lib/cx";

/**
 * Words of a sentence that filter what is below it.
 *
 * <Clause active={verdict === "unseen"} set={{ verdict: "unseen" }}>never seen 62</Clause>
 *
 * A link and not a button: the filtered page has an address, and a link can
 * break over two lines of a headline where a button cannot. Pressing it again
 * takes the filter off. Changes the address in place, without a step in the
 * history, and everything reading it through useUrlState follows.
 *
 * @param {object} set      Query parameters that turn the filter on.
 * @param {boolean} active
 */
const Clause = ({ set, active = false, plain = false, className = "", children, ...rest }) => {
  const changes = active ? Object.fromEntries(Object.keys(set).map((k) => [k, null])) : set;
  return (
    <a
      href={hrefFor(changes)}
      aria-current={active ? "true" : undefined}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        replaceAndTell(changes);
      }}
      className={cx(plain ? "transition-colors hover:text-honey aria-[current=true]:text-honey" : "clause", className)}
      {...rest}
    >
      {children}
    </a>
  );
};

export default Clause;
