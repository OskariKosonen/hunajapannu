import { goTo, hrefFor } from "../../lib/nav";
import { isPlainClick } from "./plainClick";

/**
 * A link to another part of the page the reader is on. Keeps the filters,
 * which PageLink drops, and is a step in the history, so Back returns to the
 * link.
 *
 * <HereLink hash={incidentAnchor(incident)}>5</HereLink>
 * <HereLink set={{ day: incident.from }} hash="year">22 Oct 2026</HereLink>
 *
 * Give the target tabIndex={-1} and focus goes with it, so that Tab carries on
 * from there and a screen reader says where it is.
 *
 * @param {string} hash     Id of the element to land on.
 * @param {object} [set]    Query parameters to change on the way; null removes one.
 * @param {boolean} [plain] Without the underline.
 */
const HereLink = ({ hash, set = {}, plain = false, className = "", children, ...rest }) => (
  <a
    href={hrefFor(set, hash)}
    onClick={(e) => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      goTo(set, hash);
      document.getElementById(hash)?.focus({ preventScroll: true });
    }}
    className={`${plain ? "" : "link"} ${className}`}
    {...rest}
  >
    {children}
  </a>
);

export default HereLink;
