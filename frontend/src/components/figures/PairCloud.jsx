import { memo, useState } from "react";
import PickLink from "../ui/PickLink";
import Readout from "../ui/Readout";
import { ErrorNotice } from "../ui/states";
import { useApi, buildUrl } from "../../hooks/useApi";
import { usePick, usePickFact } from "../../hooks/usePick";
import { API } from "../../lib/api";
import { credPick } from "../../lib/picks";
import { formatNumber } from "../../lib/format";
import { cx } from "../../lib/cx";

/**
 * The logins bots try most, run together as the text they are. The ones that
 * give the username again as the password are honey, which is the point of it,
 * until the reader follows one in particular.
 *
 * @param {number} [count]  How many pairs.
 */
const PairCloud = ({ count = 26 }) => {
  const api = useApi(buildUrl(API.CREDENTIALS, { limit: count }));
  const { pick, isPicked } = usePick();
  const [hovered, setHovered] = useState(null);
  const following = pick?.kind === "cred";
  const followed = following ? api.rows.find((r) => isPicked(credPick(r.username, r.password))) : undefined;
  const shown = hovered ?? followed;
  usePickFact("pairs", followed ? `Tried ${formatNumber(followed.total)} times from ${formatNumber(followed.unique_ips)} addresses.` : "");

  if (api.error && api.rows.length === 0) {
    return <ErrorNotice onRetry={api.refetch}>Could not load the logins: {api.error}</ErrorNotice>;
  }
  return (
    <div>
      <ul className="mono flex min-h-[25rem] flex-wrap content-start gap-x-[1.1em] text-[clamp(16px,1.42vw,19.5px)] leading-[1.85] text-fg-muted">
        {api.rows.map((r) => {
          const id = credPick(r.username, r.password);
          const same = r.username === r.password && r.password;
          return (
            <li key={id} onPointerEnter={() => setHovered(r)} onPointerLeave={() => setHovered(null)} className="max-w-full truncate">
              <PickLink pick={id} plain className={cx("block truncate", same && !following && "text-honey")}>
                {r.username || "(none)"} / {r.password || "(none)"}
              </PickLink>
            </li>
          );
        })}
      </ul>
      <Readout>
        {shown ? (
          <>
            <strong className="mono">
              {shown.username} / {shown.password}
            </strong>
            tried {formatNumber(shown.total)} times from {formatNumber(shown.unique_ips)} addresses.
          </>
        ) : api.rows.length > 0 ? (
          `The ${api.rows.length} most used of ${formatNumber(api.total)} pairs. Yellow ones repeat the username.`
        ) : null}
      </Readout>
    </div>
  );
};

export default memo(PairCloud);
