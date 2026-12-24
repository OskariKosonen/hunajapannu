import { memo, useMemo } from "react";
import BackLink from "../components/BackLink";
import IpCheck from "../components/IpCheck";
import DataTable from "../components/ui/DataTable";
import OutLink from "../components/ui/OutLink";
import PageHeading from "../components/ui/PageHeading";
import PageLink from "../components/ui/PageLink";
import Parts from "../components/ui/Parts";
import PickLink from "../components/ui/PickLink";
import Section from "../components/ui/Section";
import Tabs from "../components/ui/Tabs";
import { ErrorNotice, Skeleton } from "../components/ui/states";
import Transcript from "../components/figures/Transcript";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, buildUrl } from "../hooks/useApi";
import { noProfileMessage, useIpProfile } from "../hooks/useIpProfile";
import { useNearView } from "../hooks/useNearView";
import { useTitleDetail } from "../hooks/useTitle";
import { useUrlState } from "../hooks/useUrlState";
import { API } from "../lib/api";
import { attackerAnswer } from "../lib/attackerAnswer";
import { defangUrl } from "../lib/defang";
import { describeCommand, summariseSession } from "../lib/explain";
import { verdictText } from "../lib/files";
import { fileOf } from "../lib/servers";
import { countryFlag, countryName, formatDate, formatDuration, formatEventTime, formatNumber, formatTimestamp } from "../lib/format";
import { replaceParams } from "../lib/nav";
import { networkName } from "../lib/networks";
import { credPick, pickKey } from "../lib/picks";
import { clientFamily, OTHER_FAMILY } from "../lib/sshClients";
import { commandCountText } from "../lib/visits";

/**
 * One attacker: who it is in a sentence, what it did visit by visit, and where
 * else its password, its server and its tools turn up.
 *
 * A page and not a drawer over another one, because this is where the reading
 * happens: a transcript next to a table is too narrow for either. The way back
 * is at the top and returns to the same row.
 *
 * Opened by address (?ip=), by one of its visits (?session=), or both. A visit
 * alone is enough to find the address it came from.
 */

const plural = (n, one, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

// As many visits as fit beside each other. The rest are a list further down.
const TABS = 4;

const capital = (text) => text[0].toUpperCase() + text.slice(1);

const Facts = ({ p }) => {
  // A capped scan counts at least this many; the plus is the honest part.
  const n = (v) => `${formatNumber(v)}${p.window.capped ? "+" : ""}`;
  const facts = [
    ["First seen", formatDate(p.first_seen), formatTimestamp(p.first_seen)],
    ["Last seen", formatDate(p.last_seen), formatTimestamp(p.last_seen)],
    ["Visits", n(p.sessions)],
    ["Login attempts", n(p.logins)],
    ["Commands", n(p.commands)],
  ];
  return (
    <dl className="mt-8 flex flex-wrap gap-x-[clamp(28px,4.5vw,72px)] gap-y-5 tabular-nums">
      {facts.map(([label, value, title]) => (
        <div key={label} title={title}>
          <dt className="text-sm text-fg-subtle">{label}</dt>
          <dd className="text-[clamp(19px,1.7vw,24px)] font-medium leading-tight tracking-[-0.02em]">{value}</dd>
        </div>
      ))}
      <div>
        <dt className="text-sm text-fg-subtle">Network</dt>
        <dd className="text-[clamp(19px,1.7vw,24px)] font-medium leading-tight tracking-[-0.02em]">
          {p.asn ? (
            <PageLink to="who" params={{ origins: "asn", asn: String(p.asn), pick: pickKey("asn", p.asn) }} hash="networks">
              {networkName(p.org) ?? `AS${p.asn}`}
            </PageLink>
          ) : (
            "not known"
          )}
        </dd>
      </div>
    </dl>
  );
};

/** One visit, step by step. */
const Visit = ({ id }) => {
  const api = useApi(`${API.SESSIONS}/${encodeURIComponent(id)}`);
  const summary = useMemo(() => summariseSession(api.raw?.events), [api.raw]);
  if (!api.raw) {
    if (api.status === 404) return <p className="py-7 text-fg-muted">No visit is stored under this link.</p>;
    if (api.error) return <ErrorNotice onRetry={api.refetch} className="py-7">Could not load this visit: {api.error}</ErrorNotice>;
    return <Skeleton rows={9} className="mt-6" />;
  }
  const { session, events } = api.raw;
  return (
    <>
      <Transcript
        id={id}
        events={events}
        techniques
        heading={
          <p className="max-w-[44em] text-lg leading-relaxed md:text-xl">
            {summary}{" "}
            <span className="text-fg-muted">
              {capital(commandCountText(api.raw))} in {session.duration_ms < 1000 ? "less than a second" : formatDuration(session.duration_ms)}.
            </span>
          </p>
        }
      />
      {session.truncated && <p className="mt-4 text-sm text-fg-subtle">This visit went on for longer than can be shown.</p>}
    </>
  );
};

const VISIT_COLUMNS = [
  { key: "when", header: "Started", opens: true, phone: "title", render: (v) => formatEventTime(v.started_at) },
  {
    key: "what",
    header: "What happened",
    phone: "line",
    className: "text-fg-muted",
    render: (v) =>
      [v.logins > 0 && plural(v.logins, "login attempt"), v.commands > 0 && commandCountText(v)].filter(Boolean).join(", ") ||
      "connected and left",
  },
  {
    key: "long",
    header: "Lasted",
    align: "right",
    phone: "aside",
    className: "text-fg-muted",
    render: (v) => formatDuration(new Date(v.ended_at) - new Date(v.started_at)),
  },
];

const Visits = ({ p, asked }) => {
  const recent = p.recent_sessions;
  // The one asked for, else the one with the most to see, else the newest.
  const telling = recent.reduce((a, b) => (b.commands > a.commands ? b : a), recent[0]);
  const [chosen, setChosen] = useUrlState("session");
  const id = chosen || asked || telling.session_id;
  const choose = (next) => {
    // With the address beside it, the link still means this attacker.
    replaceParams({ ip: p.ip });
    setChosen(next);
  };

  // The chosen visit always has a tab, also when it is an old one.
  const listed = recent.slice(0, TABS);
  const own = recent.find((v) => v.session_id === id);
  const tabbed = listed.includes(own) ? listed : [...listed.slice(0, TABS - 1), own ?? { session_id: id }];
  const others = recent.filter((v) => !tabbed.includes(v));

  return (
    <Section
      tight
      id="visit"
      title={p.sessions > 1 ? "What it did here" : "Its one visit"}
      lede={
        p.sessions > recent.length
          ? `The newest ${recent.length} of ${formatNumber(p.sessions)}${p.window.capped ? "+" : ""} visits.`
          : undefined
      }
    >
      {recent.length > 1 && (
        <Tabs
          label="Visits"
          idPrefix="visit"
          value={id}
          onChange={choose}
          className="mb-7 mt-6"
          tabs={tabbed.map((v) => ({
            id: v.session_id,
            label: v.started_at ? formatEventTime(v.started_at) : "This visit",
            hint: v.started_at ? (v.commands > 0 ? commandCountText(v) : "no commands") : "an older one",
          }))}
        />
      )}
      <div
        {...(recent.length > 1 ? { role: "tabpanel", id: "visit-panel", "aria-labelledby": `visit-${id}` } : {})}
        className={recent.length > 1 ? "" : "mt-6"}
      >
        <Visit key={id} id={id} />
      </div>
      {others.length > 0 && (
        <div className="mt-10">
          <h3 className="text-xl font-medium tracking-[-0.018em]">Earlier visits</h3>
          <DataTable
            label="Earlier visits"
            className="mt-2"
            columns={VISIT_COLUMNS}
            rows={others}
            rowKey={(v) => v.session_id}
            open={(v) => ({
              label: `Visit started ${formatEventTime(v.started_at)}`,
              onClick: () => {
                choose(v.session_id);
                document.getElementById("visit")?.scrollIntoView();
              },
            })}
          />
        </div>
      )}
    </Section>
  );
};

const COMMAND_COLUMNS = [
  {
    key: "command",
    header: "Command",
    phone: "title",
    render: (c) => {
      const means = describeCommand(c.command);
      return (
        <>
          {means && <span className="block">{means}</span>}
          <PageLink to="inside" params={{ cmd: c.command.slice(0, 200) }} hash="commands" plain className="mono line-clamp-2 text-fg-muted [overflow-wrap:anywhere] hover:text-honey">
            {c.command}
          </PageLink>
        </>
      );
    },
  },
  { key: "total", header: "Times", align: "right", width: "7rem", phone: "aside", className: "text-fg-muted", render: (c) => formatNumber(c.total) },
];

/** Its most used logins and commands, when there are more than its visits show. */
const Habits = ({ p }) => (
  <>
    {p.sessions > 1 && p.top_commands.some((c) => c.total > 1) && (
      <Section
        id="commands"
        title="The commands it ran most"
        lede={p.distinct_commands > p.top_commands.length ? `${p.top_commands.length} of ${formatNumber(p.distinct_commands)} different ones.` : undefined}
      >
        <DataTable label="Commands" className="mt-4" columns={COMMAND_COLUMNS} rows={p.top_commands} rowKey={(c, i) => i} />
      </Section>
    )}
    {p.top_credentials.length > 1 && (
      <Section
        id="logins"
        title="The logins it tried most"
        lede={p.credential_pairs > p.top_credentials.length ? `${p.top_credentials.length} of ${formatNumber(p.credential_pairs)} different ones.` : undefined}
      >
        <ul className="mono mt-6 flex flex-wrap gap-x-[1.4em] text-lg leading-[1.9] text-fg-muted">
          {p.top_credentials.map((c, i) => (
            <li key={i} className="max-w-full truncate" title={plural(c.total, "time")}>
              <PickLink pick={credPick(c.username, c.password)} plain>
                {c.username || "(no username)"} / {c.password || "(no password)"}
              </PickLink>
            </li>
          ))}
        </ul>
      </Section>
    )}
  </>
);

/** Something the attacker has in common with others, and the page about it. */
const Trace = ({ name, mono = true, children, link }) => (
  <li className="grid gap-x-10 gap-y-1 border-t border-line py-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_auto]">
    <span className={`text-lg [overflow-wrap:anywhere] [&_a]:-my-1 [&_a]:inline-block [&_a]:py-1 ${mono ? "mono" : ""}`}>{name}</span>
    <p className="max-w-[40em] text-fg-muted md:min-h-[50px]">{children}</p>
    <span className="[&_a]:-my-1 [&_a]:inline-block [&_a]:py-1">{link}</span>
  </li>
);

const hostOf = (url) => url.match(/^[a-z]+:\/\/(?:[^/@]*@)?(\[[^\]]+\]|[^/:?#]+)/i)?.[1] ?? null;

const spanText = (from, to) => (formatDate(from) === formatDate(to) ? `on ${formatDate(from)}` : `from ${formatDate(from)} to ${formatDate(to)}`);

const Traces = ({ p }) => {
  const [ref, near] = useNearView();
  const login = p.top_credentials[0];
  // Shared logins and servers are the interesting part, and other endpoints
  // know about them. One request each, once somebody scrolls down here.
  const credsApi = useApi(near && login?.password ? buildUrl(API.CREDENTIALS, { search: login.password, limit: 100 }) : null);
  const wantsHosts = p.download_urls.rows.length > 0;
  const hostsApi = useApi(near && wantsHosts ? buildUrl(API.PAYLOAD_HOSTS, { limit: 200 }) : null);

  const pair = credsApi.rows.find((c) => c.username === login?.username && c.password === login?.password);
  const own = [...new Set(p.download_urls.rows.map(hostOf).filter(Boolean))].slice(0, 3);
  const names = [...new Set(p.download_urls.rows.map(fileOf).filter(Boolean))].slice(0, 2);
  const servers = (name) =>
    hostsApi.rows.filter((h) => !own.includes(h.host) && h.urls.some((u) => fileOf(u) === name));

  const left = (pick, label = "What they leave") => (
    <PageLink to="left" params={{ pick }} hash="servers">
      {label}
    </PageLink>
  );
  const traces = [
    login?.password && (
      <Trace
        key="login"
        name={<PickLink pick={credPick(login.username, login.password)}>{login.username || "(no username)"} / {login.password}</PickLink>}
        link={
          <PageLink to="guess" params={{ cred: login.password, pick: credPick(login.username, login.password) }} hash="pairs">
            What they try
          </PageLink>
        }
      >
        {p.credential_pairs === 1 ? "The one login it used." : "The login it used most."}{" "}
        {pair &&
          (Number(pair.unique_ips) > 1
            ? `${formatNumber(pair.unique_ips)} addresses have tried the same one since ${formatDate(pair.first_seen)}, ${formatNumber(pair.total)} times in all.`
            : "No other address has tried it.")}
      </Trace>
    ),
    ...own.map((host) => {
      const h = hostsApi.rows.find((row) => row.host === host);
      return (
        <Trace key={host} name={<PickLink pick={pickKey("host", host)}>{defangUrl(host)}</PickLink>} link={left(pickKey("host", host))}>
          A server its commands download from.{" "}
          {h && `Commands caught here have asked it for ${plural(h.url_count, "file")}, ${spanText(h.first_seen, h.last_seen)}.`}
        </Trace>
      );
    }),
    ...names
      .map((name) => ({ name, others: servers(name) }))
      .filter(({ others }) => others.length > 0)
      .map(({ name, others }) => (
        <Trace key={`name-${name}`} name={<PickLink pick={pickKey("name", name)}>{name}</PickLink>} link={left(pickKey("name", name))}>
          A file it asked for. {others.length === 1 ? "One other server has" : `${others.length} other servers have`} handed out one with
          the same name{others.length === 1 ? `: ${defangUrl(others[0].host)}` : ""}.
        </Trace>
      )),
    ...p.files.map((f) => (
      <Trace
        key={f.sha256}
        name={`${f.sha256.slice(0, 16)}…`}
        link={
          <PageLink to="left" params={{ file: f.sha256 }} hash="files">
            What they leave
          </PageLink>
        }
      >
        A file it left here. {f.vt_malicious == null ? "" : verdictText({ vt_found: true, ...f })}
      </Trace>
    )),
    (p.client.client_version || p.client.hassh) && (
      <Trace
        key="client"
        mono={false}
        name={(p.client.client_version ?? "Unnamed SSH client").replace(/^SSH-2\.0-/, "")}
        link={
          <PageLink to="who" hash="tools">
            Who attacks
          </PageLink>
        }
      >
        The software it connects with
        {clientFamily(p.client.client_version) !== OTHER_FAMILY && `, ${clientFamily(p.client.client_version).note}`}.{" "}
        {p.client.shared_with === 0 && "No other address seen here has the same fingerprint."}
        {p.client.shared_with > 0 && `${plural(p.client.shared_with, "other address has", "other addresses have")} the same fingerprint.`}
      </Trace>
    ),
    p.peer && (
      <Trace
        key="peer"
        mono={false}
        name="Panchan, a worm"
        link={
          <PageLink to="who" hash="peers">
            Who attacks
          </PageLink>
        }
      >
        It is on {formatNumber(p.peer.list_count)} of the {formatNumber(p.peer.lists)} lists of infected machines that this worm
        brought here, {spanText(p.peer.first_seen, p.peer.last_seen)}.
      </Trace>
    ),
    p.payload_host && (
      <Trace key="payload" mono={false} name="A download server itself" link={left(pickKey("host", p.ip))}>
        Commands caught here download files from {plural(p.payload_host.urls, "address", "addresses")} on it.
      </Trace>
    ),
    p.tunnels.requests > 0 && (
      <Trace
        key="relay"
        mono={false}
        name="Relaying"
        link={
          <PageLink to="inside" hash="relay">
            What they do
          </PageLink>
        }
      >
        It asked {p.tunnels.requests === 1 ? "once" : `${formatNumber(p.tunnels.requests)} times`} to be connected through this server to
        somewhere else, such as{" "}
        <span className="mono [overflow-wrap:anywhere]">
          {p.tunnels.destinations[0].dst_host}:{p.tunnels.destinations[0].dst_port ?? "?"}
        </span>
        . All refused.
      </Trace>
    ),
  ].filter(Boolean);

  return (
    <div ref={ref}>
      {traces.length > 0 && (
        <Section id="traces" title="Where else this turns up">
          <ul className="mt-7">{traces}</ul>
        </Section>
      )}
    </div>
  );
};

const Elsewhere = ({ ip }) => (
  <p className="mt-8 text-fg-muted">
    What others know about it: <OutLink href={`https://www.abuseipdb.com/check/${ip}`}>AbuseIPDB</OutLink>,{" "}
    <OutLink href={`https://www.virustotal.com/gui/ip-address/${ip}`}>VirusTotal</OutLink>
  </p>
);

const Profile = ({ p, asked }) => (
  <>
    {p.events > 0 && <Facts p={p} />}
    {p.window.capped && (
      <p className="mt-5 max-w-[44em] text-sm text-fg-subtle">
        Its history goes back further. The figures cover its newest {formatNumber(p.window.limit)} events, recorded since{" "}
        {formatDate(p.window.from)}, so a plus means at least that many.
      </p>
    )}
    {(p.recent_sessions.length > 0 || asked) && (
      <ErrorBoundary name="Its visits">
        <Visits p={p} asked={asked} />
      </ErrorBoundary>
    )}
    <ErrorBoundary name="Its habits">
      <Habits p={p} />
    </ErrorBoundary>
    <ErrorBoundary name="Where else it turns up">
      <Traces p={p} />
    </ErrorBoundary>
    <Elsewhere ip={p.ip} />
  </>
);

/** The page of one address. Mounted anew for another one. */
const Attacker = ({ text, session }) => {
  const { ip, state, profile, error } = useIpProfile(text);
  const [checked, setChecked] = useUrlState("check");
  useTitleDetail(ip ?? "");

  const answer = state === "invalid" ? null : attackerAnswer(profile, { ip, notFound: state === "unseen" });
  const invalid = state === "invalid" ? noProfileMessage(state) : null;
  return (
    <>
      <PageHeading
        above={<BackLink className="mb-3" />}
        className="!pt-[clamp(10px,1.6vw,24px)]"
        sizeClass="text-[clamp(28px,3.9vw,54px)] leading-[1.09] tracking-[-0.032em]"
        question={`Who is ${ip ?? text.slice(0, 60)}?`}
        answer={
          answer ? (
            <Parts parts={answer.parts} />
          ) : (
            (invalid?.title ?? (state === "error" ? "This address could not be looked up." : "Looking it up."))
          )
        }
        minLines={[4, 2]}
      >
        {/* A line whatever happens, so the figures do not move when it comes. */}
        <p className="mt-5 min-h-[1.5em] max-w-[44em] text-lede text-fg-muted">
          {invalid?.text}
          {/* The heading has the country. */}
          {profile?.city && (
            <>
              <span aria-hidden="true">{countryFlag(profile.country_iso)}</span> {profile.city}, {countryName(profile.country_iso)}.{" "}
            </>
          )}
          {answer?.more[0]}
        </p>
        {state === "error" && <ErrorNotice className="mt-5">{error}</ErrorNotice>}
      </PageHeading>

      {profile ? <Profile p={profile} asked={session} /> : state === "loading" ? <Skeleton rows={12} className="mt-24" /> : null}
      {state === "unseen" && <Elsewhere ip={ip} />}

      <Section id="check" title="Found another address in your own logs?">
        <IpCheck key={checked} value={checked} onCheck={setChecked} className="mt-5" />
      </Section>
    </>
  );
};

/** A link to a visit alone: the visit knows whose it was. */
const ByVisit = ({ session }) => {
  const api = useApi(`${API.SESSIONS}/${encodeURIComponent(session)}`);
  const ip = api.raw?.session?.src_ip;
  if (ip) return <Attacker text={ip} session={session} />;

  const gone = api.status === 404 || api.status === 400 || (api.raw && !ip);
  return (
    // As tall as the window whatever the answer, so that the footer stays put
    // when a list of twelve lines turns out to be one sentence.
    <div className="min-h-screen">
      <PageHeading
        above={<BackLink className="mb-3" />}
        question="Who was this?"
        answer={gone ? "No visit is stored under this link." : api.error ? "This visit could not be loaded." : "Looking up the visit."}
      >
        {gone ? (
          <p className="mt-5 max-w-[40em] text-lede text-fg-muted">
            The link may have been cut short. <PageLink to="overview" hash="now">See who is here now</PageLink>
          </p>
        ) : api.error ? (
          <ErrorNotice onRetry={api.refetch} className="mt-5">{api.error}</ErrorNotice>
        ) : (
          <Skeleton rows={12} className="mt-24" />
        )}
      </PageHeading>
    </div>
  );
};

const AttackerPage = ({ ip, session }) => (ip ? <Attacker text={ip} session={session} /> : <ByVisit session={session} />);

export default memo(AttackerPage);
