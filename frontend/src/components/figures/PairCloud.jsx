import { memo, useState } from "react";
import PickLink from "../ui/PickLink";
import Readout from "../ui/Readout";
import { ErrorNotice } from "../ui/states";
import { useApi, buildUrl } from "../../hooks/useApi";
import { usePick, usePickFact } from "../../hooks/usePick";
import { API } from "../../lib/api";
import { credPick } from "../../lib/picks";
import { formatNumber } from "../../lib/format";
import { plural } from "../../lib/parts";
import { PASSWORD_KINDS, passwordKind } from "../../lib/passwords";
import { cx } from "../../lib/cx";

/**
 * The logins bots try most, run together as the text they are. The ones that
 * give the username again as the password are honey, which is the point of it,
 * until the reader follows one in particular.
 *
 * @param {number} [count]      How many pairs.
 * @param {number} [limit]      How many to ask for, when the page has a list of
 *   them as well and one request can serve both.
 * @param {string} [kind]       Another kind to light instead, from PASSWORD_KINDS.
 * @param {string} [className]  Size of the type and the height to hold for it.
 */
const PairCloud = ({ count = 26, limit = count, kind = "same", className = "min-h-[25rem] text-[clamp(16px,1.42vw,19.5px)]" }) => {
  const api = useApi(buildUrl(API.CREDENTIALS, { limit }));
  const pairs = api.rows.slice(0, count);
  const { pick, isPicked } = usePick();
  const [hovered, setHovered] = useState(null);
  const following = pick?.kind === "cred";
  const followed = following ? pairs.find((r) => isPicked(credPick(r.username, r.password))) : undefined;
  const shown = hovered ?? followed;
  usePickFact("pairs", followed ? `Tried ${plural(followed.total, "time")} from ${plural(followed.unique_ips, "address", "addresses")}.` : "");

  if (api.error && api.rows.length === 0) {
    return <ErrorNotice onRetry={api.refetch}>Could not load the logins: {api.error}</ErrorNotice>;
  }
  return (
    <div>
      <ul className={cx("mono flex flex-wrap content-start gap-x-[1.1em] leading-[1.85] text-fg-muted", className)}>
        {pairs.map((r) => {
          const id = credPick(r.username, r.password);
          return (
            <li key={id} onPointerEnter={() => setHovered(r)} onPointerLeave={() => setHovered(null)} className="max-w-full truncate">
              <PickLink pick={id} plain className={cx("block truncate", !following && passwordKind(r) === kind && "text-honey")}>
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
            tried {plural(shown.total, "time")} from {plural(shown.unique_ips, "address", "addresses")}.
          </>
        ) : pairs.length > 0 ? (
          `The ${pairs.length} most used of ${formatNumber(api.total)} pairs. Yellow ones ${PASSWORD_KINDS.find((k) => k.id === kind)?.among}.`
        ) : null}
      </Readout>
    </div>
  );
};

export default memo(PairCloud);
