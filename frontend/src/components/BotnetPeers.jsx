import { memo } from "react";
import DataTable from "./ui/DataTable";
import IpLink from "./ui/IpLink";
import ListFooter from "./ui/ListFooter";
import ListSpace from "./ui/ListSpace";
import PickLink from "./ui/PickLink";
import Section from "./ui/Section";
import PeerDots from "./figures/PeerDots";
import { ErrorNotice } from "./ui/states";
import { usePick } from "../hooks/usePick";
import { useShowMore } from "../hooks/useShowMore";
import { peerHeading } from "../lib/answers";
import { countryFlag, countryName, formatDate, formatNumber } from "../lib/format";
import { attackerParams } from "../lib/pages";
import { networkName } from "../lib/networks";
import { opening } from "../lib/nav";
import { textOf } from "../lib/parts";
import { pickKey } from "../lib/picks";

/**
 * The Panchan mesh as this one sensor has seen it.
 *
 * Every machine is drawn before any is listed, because the shape is the
 * finding: most are named once, and a small core has been on list after list
 * for the better part of a year.
 */
const ROWS = 10;

// Taller than its line of text, for a fingertip, without a taller row.
const HIT = "inline-block py-1 -my-1";

const COLUMNS = [
  { key: "peer", header: "Address", width: "22%", phone: "title", render: (r) => <IpLink ip={r.peer_ip} className={HIT} /> },
  {
    key: "country",
    header: "Country",
    className: "text-fg-muted",
    render: (r) =>
      r.country_iso ? (
        <>
          <span aria-hidden="true">{countryFlag(r.country_iso)}</span>{" "}
          <PickLink pick={pickKey("cc", r.country_iso)} plain className={HIT}>
            {countryName(r.country_iso)}
          </PickLink>
        </>
      ) : (
        "not known"
      ),
  },
  {
    key: "network",
    header: "Network",
    width: "29%",
    className: "text-fg-muted",
    render: (r) =>
      r.asn ? (
        <PickLink pick={pickKey("asn", r.asn)} plain className={HIT}>
          {networkName(r.org) ?? `AS${r.asn}`}
        </PickLink>
      ) : (
        "not known"
      ),
  },
  {
    key: "lists",
    header: "On lists",
    align: "right",
    width: "12%",
    phone: "aside",
    render: (r) => formatNumber(r.list_count),
    phoneRender: (r) => <span className="text-fg">{formatNumber(r.list_count)} lists</span>,
  },
  { key: "last", header: "Last named", align: "right", width: "15%", phone: "aside", className: "text-fg-subtle", nowrap: true, render: (r) => formatDate(r.last_seen) },
];

const BotnetPeers = ({ api }) => {
  const { isPicked } = usePick();
  const data = api.raw;
  const rows = data?.rows ?? [];
  const page = useShowMore(rows, { step: ROWS, total: data?.total, searchable: false, name: "peers" });
  const answer = peerHeading(data);

  return (
    <Section
      id="peers"
      title={textOf(answer.parts)}
      minLines={[3, 2]}
      lede={
        <span className="block min-h-[9em] sm:min-h-[4.5em]">
          The worm is called Panchan. It guesses its way into one server and from there into the next. Each copy brings a list of machines
          that run it already: servers that were broken into, not the people behind it. {answer.detail}
        </span>
      }
    >
      {api.error && !data ? (
        <ErrorNotice onRetry={api.refetch} className="py-7">
          Could not load the botnet&apos;s machines: {api.error}
        </ErrorNotice>
      ) : (
        <>
          <PeerDots distribution={data?.distribution} />
          {api.loading && !data ? (
            <ListSpace rows={ROWS} rowClassName="h-[98px] md:h-12" footer className="mt-8" />
          ) : (
            <DataTable
              label="Machines on the most lists"
              className="mt-8"
              columns={COLUMNS}
              rows={page.shown}
              rowKey={(r) => r.peer_ip}
              isPicked={(r) => isPicked(pickKey("cc", r.country_iso)) || isPicked(pickKey("asn", r.asn))}
              open={(r) => opening(attackerParams({ ip: r.peer_ip }))}
              emptyTitle="No lists have been caught yet."
            />
          )}
          {page.footer && <ListFooter {...page.footer} />}
        </>
      )}
    </Section>
  );
};

export default memo(BotnetPeers);
