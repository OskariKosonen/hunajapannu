import { memo, useMemo, useState } from "react";
import Section from "./ui/Section";
import DataTable from "./ui/DataTable";
import ListFooter from "./ui/ListFooter";
import Clause from "./ui/Clause";
import IpLink from "./ui/IpLink";
import OutLink from "./ui/OutLink";
import Parts from "./ui/Parts";
import PickLink from "./ui/PickLink";
import { ChevronDownIcon } from "./ui/icons";
import { useMediaQuery } from "../hooks/useApi";
import { useOpenRows } from "../hooks/useOpenRows";
import { usePick, usePickFact } from "../hooks/usePick";
import { useShowMore } from "../hooks/useShowMore";
import { serversHeading } from "../lib/answers";
import { defangUrl } from "../lib/defang";
import { networkName, shortNetworkName } from "../lib/networks";
import { plural } from "../lib/parts";
import { pickKey } from "../lib/picks";
import { atCloudProviders, fileOf, lifetime, matchesPick, pickText, sharedNames, timeAxis } from "../lib/servers";
import { countryFlag, countryName, formatNumber } from "../lib/format";
import { cx } from "../lib/cx";

/**
 * The servers attackers download from, each with the days it was in use on one
 * time axis. A row unfolds to the addresses it was asked for.
 *
 * Addresses are defanged on display. These are live malware URLs, and a
 * visitor may have this page open at work.
 */

// Following a name that is on dozens of servers should not unfold them all.
const UNFOLD_AT_MOST = 3;

/** A link in a table that follows something, and says which to the table. */
const Follow = ({ pick, className, children }) => (
  <PickLink pick={pick} plain data-pick={pick} className={cx("inline-block py-0.5", className)}>
    {children}
  </PickLink>
);

const Span = ({ host, axis, lit }) => {
  const { from, to, text } = lifetime(host);
  if (!from) return null;
  const left = axis.at(`${from}T00:00:00Z`);
  const width = axis.at(`${to}T23:59:59Z`) - left;
  return (
    <div className="relative mr-8 h-[23px]" title={text}>
      <span className="absolute inset-x-0 top-[11px] border-t border-line" />
      <span
        className={cx("absolute top-2 h-[7px] min-w-[7px] transition-colors", lit ? "bg-honey" : "bg-data")}
        style={{ left: `min(${left}%, 100% - 7px)`, width: `${width}%` }}
      />
      <span className="sr-only">{text}</span>
    </div>
  );
};

const AxisHeader = ({ axis }) => (
  <>
    <span className="sr-only">In use</span>
    <span aria-hidden="true" className="relative mr-8 block h-[23px]">
      {axis.ticks.map((t) => (
        <span key={t.at} className="absolute" style={{ left: `${t.at}%` }}>
          {t.label}
        </span>
      ))}
    </span>
  </>
);

const Urls = ({ host, pick }) => {
  const more = host.url_count - host.urls.length;
  return (
    <div className="pb-3 pt-1.5 text-sm max-md:mt-2">
      <ul className="gap-x-12 md:columns-2">
        {host.urls.map((u) => (
          <li
            key={u}
            className={cx(
              "mono break-inside-avoid py-0.5 [overflow-wrap:anywhere]",
              pick?.kind === "name" && fileOf(u) === pick.value ? "text-honey" : "text-fg-muted"
            )}
          >
            {defangUrl(u)}
          </li>
        ))}
        {more > 0 && <li className="py-0.5 text-fg-subtle">and {formatNumber(more)} more</li>}
      </ul>
      {host.is_ip && (
        <p className="mt-2.5 flex flex-wrap gap-x-7">
          <IpLink ip={host.host} className="inline-flex min-h-11 items-center md:min-h-6">
            What this address did here itself
          </IpLink>
          <OutLink href={`https://www.virustotal.com/gui/ip-address/${host.host}`} className="inline-flex min-h-11 items-center md:min-h-6">
            VirusTotal
          </OutLink>
        </p>
      )}
    </div>
  );
};

/** A long name breaks after a dot, before it breaks anywhere. */
const breakable = (name) => name.split("[.]").flatMap((part, i) => (i ? ["[.]", <wbr key={i} />, part] : part));

const Country = ({ host }) => (
  <>
    <span aria-hidden="true">{countryFlag(host.country_iso)}</span>{" "}
    <Follow pick={pickKey("cc", host.country_iso)}>{countryName(host.country_iso)}</Follow>
  </>
);
const Network = ({ host }) => <Follow pick={pickKey("asn", host.asn)}>{shortNetworkName(host.org)}</Follow>;

/** Both in one cell, where there is no room for two. */
const Whereabouts = ({ host }) => {
  if (!host.country_iso && !host.org) return host.is_ip ? "not known" : "a domain name";
  return (
    <>
      {host.country_iso && <Country host={host} />}
      {host.country_iso && host.org && ", "}
      {host.org && <Network host={host} />}
    </>
  );
};

const columnsFor = ({ axis, narrow, isPicked, isOpen, toggle }) => [
  {
    key: "host",
    header: "Server",
    phone: "title",
    mono: true,
    width: narrow ? "26%" : "23%",
    render: (h) => <Follow pick={pickKey("host", h.host)}>{breakable(defangUrl(h.host))}</Follow>,
  },
  ...(narrow
    ? [{ key: "where", header: "Where", phone: "line", width: "28%", className: "text-fg-muted", render: (h) => <Whereabouts host={h} /> }]
    : [
        {
          key: "country",
          header: "Country",
          width: "14%",
          className: "text-fg-muted",
          render: (h) =>
            h.country_iso ? <Country host={h} /> : <span className="text-fg-subtle">{h.is_ip ? "not known" : "a domain name"}</span>,
        },
        {
          key: "network",
          header: "Network",
          width: "19%",
          className: "text-fg-muted",
          render: (h) => (h.org ? <Network host={h} /> : h.is_ip && <span className="text-fg-subtle">not known</span>),
        },
      ]),
  {
    key: "span",
    // A time axis needs room for its labels. Without it, the dates in words.
    header: narrow ? "In use" : <AxisHeader axis={axis} />,
    phone: "line",
    className: "text-fg-subtle tabular-nums",
    render: (h) =>
      narrow ? `${lifetime(h).text}${lifetime(h).oneDay ? " only" : ""}` : <Span host={h} axis={axis} lit={isPicked(h)} />,
  },
  {
    key: "files",
    header: "Files",
    phone: "aside",
    align: "right",
    width: "5.5rem",
    render: (h) => {
      const open = isOpen(h);
      return (
        <button
          type="button"
          aria-expanded={open}
          aria-label={`${plural(h.url_count, "file")} from ${defangUrl(h.host)}`}
          onClick={() => toggle(h)}
          className="-my-1 inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap hover:text-honey"
        >
          <span>
            {formatNumber(h.url_count)}
            <span className="text-fg-subtle md:hidden"> {h.url_count === 1 ? "file" : "files"}</span>
          </span>
          <ChevronDownIcon size={15} className={cx("text-fg-subtle transition-transform", open && "rotate-180")} />
        </button>
      );
    },
  },
  {
    key: "attempts",
    header: "Times asked",
    phone: "aside",
    align: "right",
    width: "7rem",
    render: (h) => formatNumber(h.attempts),
    phoneRender: (h) => (
      <>
        {formatNumber(h.attempts)} <span className="text-fg-subtle">{Number(h.attempts) === 1 ? "time" : "times"}</span>
      </>
    ),
  },
];

const DownloadServers = ({ api, lifetimeFilter }) => {
  const { pick } = usePick();
  const hosts = api.rows;
  const narrow = useMediaQuery("(max-width: 1079px)");
  const axis = useMemo(() => timeAxis(hosts), [hosts]);
  const names = useMemo(() => sharedNames(hosts, pick?.kind === "name" ? pick.value : null).slice(0, 9), [hosts, pick]);
  const clouds = atCloudProviders(hosts);

  // What is being followed comes to the top, unless it was picked in the table
  // itself: there the row under the reader's finger has to stay where it is.
  const [pickedHere, setPickedHere] = useState(null);
  const oneDay = lifetimeFilter === "one-day";
  const { rows, matches, leads } = useMemo(() => {
    const kept = oneDay ? hosts.filter((h) => lifetime(h).oneDay) : hosts;
    const found = kept.filter((h) => matchesPick(h, pick));
    const first = found.length > 0 && pick.id !== pickedHere;
    return {
      leads: first,
      rows: first ? [...found, ...kept.filter((h) => !found.includes(h))] : kept,
      matches: found,
    };
  }, [hosts, oneDay, pick, pickedHere]);

  const page = useShowMore(rows, { name: "servers", resetKey: lifetimeFilter, total: oneDay ? rows.length : api.total, searchable: false });
  const shown = [...page.shown, ...matches.filter((h) => !page.shown.includes(h))];

  const open = useOpenRows("servers-open");
  const unfolds = matches.length <= UNFOLD_AT_MOST && ["host", "name"].includes(pick?.kind);
  const isOpen = (h) => open.isOpen(h.host, unfolds && matches.includes(h));
  const toggle = (h) => open.toggle(h.host, isOpen(h));
  const isPicked = (h) => matches.includes(h);

  const network = pick?.kind === "asn" ? hosts.find((h) => matchesPick(h, pick))?.org : null;
  usePickFact("servers", pickText(hosts, pick), { label: network ? networkName(network) : undefined });

  const heading = serversHeading(api.raw);

  return (
    <Section
      id="servers"
      question="Where did they download them from?"
      title={<Parts parts={heading.parts} filter={(f) => f.kind === "lifetime" && { set: { lifetime: f.value }, active: oneDay }} />}
      lede={
        api.raw && (
          <>
            {heading.detail}
            {clouds > 1 &&
              ` ${formatNumber(clouds)} are in the networks of large cloud companies, which lists of bad addresses rarely cover.`}
          </>
        )
      }
    >
      {names.length > 0 && (
        <div className="mt-6">
          <p className="text-fg-muted">Some servers hand out files with the same names, which suggests the same people behind them:</p>
          <ul className="mt-2 flex flex-wrap gap-x-7">
            {names.map((s) => (
              <li key={s.name} className="text-fg-muted">
                <PickLink pick={s.pick} className="mono inline-flex min-h-11 items-center text-fg nav:min-h-9">
                  {s.name}
                </PickLink>
                {s.others > 0 && ` and ${plural(s.others, "other")}`} on {formatNumber(s.servers)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {hosts.length > 0 && (
        <p role="status" className="mt-5 flex min-h-11 flex-wrap items-center gap-x-5 text-sm text-fg-subtle nav:min-h-8">
          {oneDay ? `${formatNumber(rows.length)} of ${formatNumber(api.total)} servers, seen on one day only.` : `${leads ? "What you follow, then the" : "The"} ones asked for the most files first.`}
          {oneDay && (
            <Clause set={{ lifetime: null }} className="text-fg-muted">
              Show all servers
            </Clause>
          )}
        </p>
      )}
      <div onClickCapture={(e) => setPickedHere(e.target.closest?.("[data-pick]")?.dataset.pick ?? null)}>
        <DataTable
          label="Download servers"
          className="mt-1"
          columns={columnsFor({ axis, narrow, isPicked, isOpen, toggle })}
          rows={shown}
          rowKey={(h) => h.host}
          loading={api.loading}
          error={api.error}
          errorLabel="Could not load the servers"
          onRetry={api.refetch}
          emptyTitle="No download commands have been caught yet."
          isPicked={isPicked}
          open={(h) => ({ onClick: () => toggle(h) })}
          renderDetail={(h) => (isOpen(h) ? <Urls host={h} pick={pick} /> : null)}
        />
      </div>
      {page.footer && shown.length < rows.length && <ListFooter {...page.footer} shown={shown.length} />}
    </Section>
  );
};

export default memo(DownloadServers);
