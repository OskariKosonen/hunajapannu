import { memo } from "react";
import { attackerParams } from "../../lib/pages";
import { goTo, hrefFor } from "../../lib/nav";
import { isPlainClick } from "./plainClick";
import { cx } from "../../lib/cx";

/**
 * An address, or one of its visits, that opens the attacker's page.
 *
 * <IpLink ip={row.src_ip} />
 * <IpLink ip={row.src_ip} session={row.session_id}>5 commands</IpLink>
 */
const IpLink = ({ ip, session, className = "", children }) => {
  if (!ip && !session) return null;
  const changes = attackerParams({ ip, session });
  return (
    <a
      href={hrefFor(changes)}
      title={ip && !session ? `Everything recorded about ${ip}` : undefined}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        goTo(changes);
      }}
      className={cx("link tabular-nums", className)}
    >
      {children ?? ip}
    </a>
  );
};

export default memo(IpLink);
