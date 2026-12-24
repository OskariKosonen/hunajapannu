import { memo } from "react";
import Drawer from "./ui/Drawer";
import TechniqueBadge from "./TechniqueBadge";
import { ErrorNotice, EmptyState, Skeleton } from "./ui/states";
import { ChevronRightIcon, ExternalIcon } from "./ui/icons";
import { noProfileMessage, useIpProfile } from "../hooks/useIpProfile";
import { attackerStory } from "../lib/attackerStory";
import { defangUrl } from "../lib/defang";
import { clientFamily, OTHER_FAMILY } from "../lib/sshClients";
import {
  countryFlag,
  countryName,
  formatDate,
  formatDuration,
  formatEventTime,
  formatNumber,
  formatTimestamp,
  networkLabel,
} from "../lib/format";

/**
 * Everything the honeypot knows about one address.
 *
 * A drawer rather than a view of its own, like the session timeline: an
 * address is always met on the way through something else, a feed or a table,
 * and closing the profile puts the reader back there. Opening a session from
 * here swaps drawers, and closing that one returns to this.
 *
 * It opens with a sentence, because the figures under it only mean something
 * to a reader who already knows what to look for.
 */

const plural = (n, one, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

const Section = ({ title, note, children }) => (
  <section className="border-t border-line pt-4">
    <h3 className="text-sm font-semibold text-fg">{title}</h3>
    {note && <p className="mt-0.5 text-xs text-fg-subtle">{note}</p>}
    <div className="mt-2">{children}</div>
  </section>
);

const Rows = ({ children }) => <ul className="divide-y divide-line/70 text-sm">{children}</ul>;

const Count = ({ children }) => <span className="shrink-0 tabular-nums text-fg-muted">{children}</span>;

/** "165×". Once is what a listed thing already means, so it says nothing. */
const Times = ({ n }) => (n > 1 ? <Count>{formatNumber(n)}×</Count> : null);

const Credentials = ({ p }) => (
  <Section
    title="Passwords it tried"
    note={
      p.credential_pairs > p.top_credentials.length
        ? `The ${p.top_credentials.length} most used of ${formatNumber(p.credential_pairs)} username and password pairs.`
        : undefined
    }
  >
    <Rows>
      {p.top_credentials.map((c, i) => (
        <li key={i} className="flex items-baseline justify-between gap-3 py-1.5">
          <span className="min-w-0 truncate font-mono text-[0.8125rem] text-fg">
            {c.username || "—"}
            <span className="text-fg-subtle"> / </span>
            {c.password || "—"}
          </span>
          <Times n={c.total} />
        </li>
      ))}
    </Rows>
  </Section>
);

const Commands = ({ p, mitreById }) => (
  <Section
    title="Commands it ran"
    note={
      p.distinct_commands > p.top_commands.length
        ? `The ${p.top_commands.length} most used of ${formatNumber(p.distinct_commands)} different commands.`
        : undefined
    }
  >
    <Rows>
      {p.top_commands.map((c, i) => (
        <li key={i} className="py-2">
          <div className="flex items-start justify-between gap-3">
            <span
              className="line-clamp-3 min-w-0 font-mono text-[0.8125rem] text-fg [overflow-wrap:anywhere]"
              title={c.command}
            >
              {c.command}
            </span>
            <Times n={c.total} />
          </div>
          {c.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {c.tags.map((id) => (
                <TechniqueBadge key={id} id={id} technique={mitreById[id]} />
              ))}
            </div>
          )}
        </li>
      ))}
    </Rows>
  </Section>
);

const Client = ({ client }) => {
  const family = clientFamily(client.client_version);
  return (
    <Section title="SSH client">
      <div className="text-sm text-fg-muted">
        {client.client_version && (
          <p>
            <span className="font-mono text-[0.8125rem] text-fg [overflow-wrap:anywhere]">{client.client_version}</span>
            {family !== OTHER_FAMILY && `, ${family.label}: ${family.note}`}
          </p>
        )}
        {client.hassh && (
          <p className="mt-1">
            Fingerprint{" "}
            <span className="font-mono text-[0.8125rem] text-fg [overflow-wrap:anywhere]" title="HASSH of its key exchange">
              {client.hassh}
            </span>
            {client.shared_with === 0 && ", seen from no other address"}
            {client.shared_with > 0 &&
              `, shared with ${plural(client.shared_with, "other address", "other addresses")}`}
          </p>
        )}
      </div>
    </Section>
  );
};

const Downloads = ({ urls }) => (
  <Section
    title="Downloads its commands asked for"
    note={urls.total > urls.rows.length ? `${urls.rows.length} of ${formatNumber(urls.total)} URLs, defanged.` : "Defanged."}
  >
    <Rows>
      {urls.rows.map((u) => (
        <li key={u} className="py-1.5 font-mono text-[0.8125rem] text-fg [overflow-wrap:anywhere]">
          {defangUrl(u)}
        </li>
      ))}
    </Rows>
  </Section>
);

const Files = ({ files }) => (
  <Section title="Files it left here">
    <Rows>
      {files.map((f) => (
        <li key={f.sha256} className="flex items-baseline justify-between gap-3 py-1.5">
          <a
            href={`/?view=malware&file=${f.sha256}`}
            className="min-w-0 truncate font-mono text-[0.8125rem] text-info underline-offset-2 hover:underline"
            title={f.sha256}
          >
            {f.sha256}
          </a>
          <Count>
            {f.vt_malicious == null ? "not scanned" : `flagged by ${plural(f.vt_malicious, "engine")}`}
          </Count>
        </li>
      ))}
    </Rows>
  </Section>
);

const Relays = ({ tunnels }) => (
  <Section
    title="Relay attempts"
    note={`${plural(tunnels.requests, "request")} to open a connection from here to somewhere else. All refused.`}
  >
    <Rows>
      {tunnels.destinations.map((d) => (
        <li key={`${d.dst_host}:${d.dst_port}`} className="flex items-baseline justify-between gap-3 py-1.5">
          <span className="min-w-0 truncate font-mono text-[0.8125rem] text-fg" title={d.dst_host}>
            {d.dst_host}
            <span className="text-fg-subtle">:{d.dst_port ?? "?"}</span>
          </span>
          <Times n={d.requests} />
        </li>
      ))}
    </Rows>
  </Section>
);

const Peer = ({ peer }) => {
  const [first, last] = [formatDate(peer.first_seen), formatDate(peer.last_seen)];
  return (
    <Section title="Botnet peer">
      <p className="text-sm text-fg-muted">
        On <span className="tabular-nums text-fg">{formatNumber(peer.list_count)}</span> of the{" "}
        <span className="tabular-nums text-fg">{formatNumber(peer.lists)}</span> peer lists the Panchan worm has been
        captured with, {first === last ? `on ${first}` : `from ${first} to ${last}`}.
      </p>
    </Section>
  );
};

const Sessions = ({ p, onOpenSession }) => (
  <Section
    title={p.sessions > p.recent_sessions.length ? "Latest sessions" : "Sessions"}
    note={
      p.sessions > p.recent_sessions.length
        ? `${p.recent_sessions.length} of ${formatNumber(p.sessions)}${p.window.capped ? "+" : ""}. Open one to see it step by step.`
        : "Open one to see it step by step."
    }
  >
    <ul className="-mx-2">
      {p.recent_sessions.map((s) => (
        <li key={s.session_id}>
          <button
            type="button"
            onClick={() => onOpenSession(s.session_id)}
            className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-surface-2"
          >
            <span className="w-32 shrink-0 tabular-nums text-fg" title={formatTimestamp(s.started_at)}>
              {formatEventTime(s.started_at)}
            </span>
            <span className="min-w-0 flex-1 text-fg-muted">
              {[
                s.logins > 0 && plural(s.logins, "login"),
                s.commands > 0 && plural(s.commands, "command"),
              ]
                .filter(Boolean)
                .join(", ") || "connected only"}
            </span>
            <span className="hidden shrink-0 tabular-nums text-fg-subtle sm:inline">
              {formatDuration(new Date(s.ended_at) - new Date(s.started_at))}
            </span>
            <ChevronRightIcon size={15} className="text-fg-subtle" />
          </button>
        </li>
      ))}
    </ul>
  </Section>
);

const Facts = ({ p }) => {
  // A capped scan counts at least this many; the plus is the honest part.
  const n = (v) => `${formatNumber(v)}${p.window.capped ? "+" : ""}`;
  const facts = [
    ["Events", n(p.events)],
    ["Sessions", n(p.sessions)],
    ["Login attempts", n(p.logins)],
    ["Commands", n(p.commands)],
    ["First seen", formatDate(p.first_seen), formatTimestamp(p.first_seen)],
    ["Last seen", formatDate(p.last_seen), formatTimestamp(p.last_seen)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-3">
      {facts.map(([label, value, title]) => (
        <div key={label} className="bg-surface px-3 py-2.5" title={title}>
          <dt className="text-xs text-fg-subtle">{label}</dt>
          <dd className="mt-0.5 text-base tabular-nums text-fg">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

const Elsewhere = ({ ip }) => {
  const link = "inline-flex items-center gap-1 text-fg-muted underline-offset-2 hover:text-fg hover:underline";
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-xs text-fg-subtle">
      <span>What others know about it:</span>
      <a className={link} href={`https://www.abuseipdb.com/check/${ip}`} target="_blank" rel="noreferrer">
        AbuseIPDB <ExternalIcon size={11} />
      </a>
      <a className={link} href={`https://www.virustotal.com/gui/ip-address/${ip}`} target="_blank" rel="noreferrer">
        VirusTotal <ExternalIcon size={11} />
      </a>
    </p>
  );
};

const Profile = ({ p, mitreById, onOpenSession }) => (
  <div className="space-y-5">
    <div>
      <p className="text-lg text-fg">{attackerStory(p)}</p>
      {p.window.capped && (
        <p className="mt-2 text-sm text-fg-muted">
          Its history goes back further. Everything below covers those events, recorded since{" "}
          {formatDate(p.window.from)}, so a plus means at least that many.
        </p>
      )}
    </div>
    {p.events > 0 && <Facts p={p} />}
    {p.top_commands.length > 0 && <Commands p={p} mitreById={mitreById} />}
    {p.top_credentials.length > 0 && <Credentials p={p} />}
    {p.download_urls.rows.length > 0 && <Downloads urls={p.download_urls} />}
    {p.files.length > 0 && <Files files={p.files} />}
    {p.tunnels.requests > 0 && <Relays tunnels={p.tunnels} />}
    {(p.client.client_version || p.client.hassh) && <Client client={p.client} />}
    {p.peer && <Peer peer={p.peer} />}
    {p.recent_sessions.length > 0 && <Sessions p={p} onOpenSession={onOpenSession} />}
    <Elsewhere ip={p.ip} />
  </div>
);

const AttackerDrawer = ({ text, mitreById = {}, onOpenSession, onClose }) => {
  const { ip, state, profile, error } = useIpProfile(text);
  const missing = ["invalid", "private", "unseen"].includes(state) ? noProfileMessage(state, ip) : null;
  const place = profile && [profile.city, profile.country_iso && countryName(profile.country_iso)].filter(Boolean).join(", ");

  return (
    <Drawer
      label="Attacker profile"
      closeLabel="Close attacker profile"
      onClose={onClose}
      header={
        <>
          <div className="mt-1 flex items-center gap-2 text-lg font-semibold text-fg">
            <span aria-hidden="true">{countryFlag(profile?.country_iso)}</span>
            <span className="min-w-0 break-all font-mono text-info">{ip ?? text.slice(0, 60)}</span>
          </div>
          {/* Two lines from the start, so the answer arriving moves nothing. */}
          <div className="mt-0.5 min-h-[1.25rem] text-sm text-fg-muted truncate">{place}</div>
          <div className="min-h-[1.25rem] text-sm text-fg-subtle truncate">{profile && networkLabel(profile)}</div>
        </>
      }
    >
      {profile ? (
        <Profile p={profile} mitreById={mitreById} onOpenSession={onOpenSession} />
      ) : missing ? (
        <div className="space-y-5">
          <EmptyState title={missing.title} hint={missing.text} />
          {state === "unseen" && <Elsewhere ip={ip} />}
        </div>
      ) : state === "error" ? (
        <ErrorNotice>Failed to load this address: {error}</ErrorNotice>
      ) : (
        <Skeleton rows={10} />
      )}
    </Drawer>
  );
};

export default memo(AttackerDrawer);
