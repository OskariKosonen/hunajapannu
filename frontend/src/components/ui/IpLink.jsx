import { memo } from "react";
import { cx } from "../../lib/cx";
import { useOpenIp } from "../../hooks/useIpLink";

/**
 * An address that opens its profile. A real link (?ip=...), so it can be
 * copied or opened in a new tab; a plain click opens the drawer in place.
 *
 * pointer-events-auto is for the phone cards in DataTable, where the row's
 * own button lies over the content and only links stay reachable.
 */
const IpLink = ({ ip, className = "", children }) => {
  const openIp = useOpenIp();
  if (!ip) return null;
  return (
    <a
      href={`/?ip=${encodeURIComponent(ip)}`}
      title={`Everything recorded about ${ip}`}
      onClick={(e) => {
        if (!openIp || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        openIp(ip);
      }}
      className={cx(
        "pointer-events-auto font-mono text-info underline-offset-2 hover:underline focus-visible:underline",
        className
      )}
    >
      {children ?? ip}
    </a>
  );
};

export default memo(IpLink);
