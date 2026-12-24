/**
 * The sentence that answers each question, built from what the API returned.
 *
 * Exports
 *   QUESTIONS                 { who, guess, inside, left, running, now }: the questions
 *
 *   The headline of each page, and of its section on the front page:
 *   whoAnswer({ concentration, topAsn, summary })     /origins/concentration, /top-asn, /summary
 *   guessAnswer(anatomy)                              /creds/anatomy
 *   insideAnswer(commands)                            /commands, unfiltered
 *   leftAnswer(files)                                 /files, unfiltered
 *   runningAnswer(now?)                               lib/incidents.js, no request
 *   nowAnswer({ summary, hours })                     /summary, /events-per-hour
 *   breakInAnswer(featured)                           /sessions/featured or /sessions/<id>
 *   answersFrom(data, now?)   all six at once, by id, for the menu; data has the
 *                             names above plus `anatomy`, `commands`, `files`
 *
 *   Section headings, same shape:
 *   countryHeading({ countries, summary })            /top-countries
 *   clientHeading(clients), fingerprintHeading(clients)      /clients
 *   peerHeading(peers)                                /peers
 *   usernameHeading(anatomy), lengthHeading(anatomy)  /creds/anatomy
 *   pairHeading(creds)                                /creds, unfiltered
 *   commandHeading(commands), techniqueHeading(commands)     /commands, unfiltered
 *   probeHeading(probes, limit)                       /probes, and the limit asked for
 *   relayHeading(tunnels)                             /tunnels
 *   oldFilesHeading(files), serversHeading(hosts)     need every row: limit=1000, limit=200
 *   historyHeading(history)                           /history
 *   workingHeading(status, failed, now)               /status
 *   soFar(summary, now?)                              /summary, the introduction's figures
 *
 * Every one returns
 *   { id, state, parts, text, detail }
 *     state   "ready"    the claim holds, with its figures
 *             "changed"  the data is here and the claim no longer holds, so this
 *                        is a different sentence that does
 *             "missing"  no data (loading or failed): a sentence without figures
 *     parts   lib/parts.js. `filter` is { kind, value }:
 *               networks   0.5        the networks that make up half
 *               guess      "same"     username repeated as password
 *               technique  "T1082"    the ?tag= of /commands
 *               verdict    "malicious" | "notFound"     lib/files.js
 *               lifetime   "one-day"  servers seen on one day only
 *               day        "2026-05-22"
 *     detail  one more sentence with the denominators, or ""
 *
 *   sharedFileNames(hosts) -> [{ name, servers, pick }], names on several servers
 *
 * No figure, name or comparison is typed in here. "Most" and "more than any
 * other" are worked out each time, and drop out when they stop being true.
 */

import { describeCommand, summariseSession } from "./explain";
import { countryInProse, formatClock, formatNumber } from "./format";
import { fileVerdict } from "./files";
import { formatDay } from "./history";
import { INCIDENTS } from "./incidents";
import { plural, say, textOf } from "./parts";
import { pickKey } from "./pickKey";
import { clientFamily, groupClients } from "./sshClients";
import { formatSpan, headline, secondsSince } from "./status";
import { commandCountText } from "./visits";

export const QUESTIONS = {
  who: "Who is attacking?",
  guess: "What do they try first?",
  inside: "What do they do once they are in?",
  left: "What do they leave behind?",
  running: "How is this built and kept running?",
  now: "What is happening right now?",
};

const make = (state) => (id, parts, detail = "") => ({ id, state, parts, text: textOf(parts), detail });
const ready = make("ready");
const changed = make("changed");
const missing = make("missing");

const n = formatNumber;
/** Counts out of the database arrive as strings. Not a number is null. */
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const share = (part, whole) => Math.round((part / whole) * 100);
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

/* ------------------------------------------------------------------------ */
/* Who                                                                       */
/* ------------------------------------------------------------------------ */

/**
 * Half of what? The API counts the events whose network is known, a few
 * percent fewer than all of them. "Half of all events" is only said when the
 * networks reach half of the larger number too, to the nearest percent.
 */
function halfOf({ concentration, topAsn, summary }, networks) {
  const all = num(summary?.lifetimeEvents);
  const rows = topAsn?.rows ?? [];
  const sum = rows.length >= networks ? rows.slice(0, networks).reduce((s, r) => s + Number(r.total), 0) : concentration.events / 2;
  return all && share(sum, all) >= 50 ? "half of all events" : "half of the events whose network is known";
}

export function whoAnswer({ concentration, topAsn, summary } = {}) {
  const networks = num(concentration?.networks);
  const half = concentration?.thresholds?.find((t) => t.share === 0.5)?.networks;
  if (!networks || !half) return missing("who", say`Every address that connects is recorded, with its network and country.`);
  const largest = topAsn?.rows?.[0];
  const detail = largest
    ? `The largest is ${networkName(largest.org) || `AS${largest.asn}`}, with ${plural(largest.total, "event")} from ${plural(largest.unique_ips, "address", "addresses")}.`
    : "";
  // Below a few dozen networks the split says more about the sample than the
  // internet, and half of the networks sending half is no finding.
  if (networks < 50 || half * 4 > networks) return changed("who", say`Events have come from ${n(networks)} networks.`, detail);
  return ready(
    "who",
    say`${{ text: `${n(half)} of ${n(networks)} networks`, filter: { kind: "networks", value: 0.5 } }} sent ${halfOf({ concentration, topAsn, summary }, half)}.`,
    detail
  );
}

const NETWORK_NAMES = {
  "DIGITALOCEAN-ASN": "DigitalOcean",
  "GOOGLE-CLOUD-PLATFORM": "Google Cloud",
  "MICROSOFT-CORP-MSN-AS-BLOCK": "Microsoft",
};
/** The registry's name for a network, less its paperwork: "Chinanet", "DigitalOcean". */
function networkName(org) {
  if (!org) return "";
  return NETWORK_NAMES[org] ?? org.replace(/-(?:ASN?|AS-BLOCK|AP)$/i, "").replace(/,? (?:Ltd|LLC|Inc|S\.A)\.?$/i, "");
}

export function countryHeading({ countries, summary } = {}) {
  const [top, second] = countries ?? [];
  const total = num(top?.total);
  if (!total) return missing("countries", say`The countries the addresses are registered in.`);
  // The same table summed, so a country's share of it is exact.
  const all = num(summary?.lifetimeEvents) ?? countries.reduce((s, c) => s + Number(c.total), 0);
  const place = { text: countryInProse(top.country_iso), pick: pickKey("cc", top.country_iso) };
  const detail = `${plural(total, "event")} from ${plural(top.unique_ips, "address", "addresses")}. The country is where the address is, not who is behind it.`;
  if (second && Number(second.total) >= total) return changed("countries", say`Events have come from ${n(countries.length)} countries.`);
  return ready("countries", say`${share(total, all)}% of events came from addresses in ${place}, more than from any other country.`, detail);
}

export function clientHeading(clients) {
  if (!clients?.versioned) return missing("clients", say`The software that connects, by the name it gives.`);
  const top = groupClients(clients.versions, clients.versioned).find((f) => f.id !== "other");
  const part = top ? share(top.sessions, clients.versioned) : 0;
  const detail = `Of ${plural(clients.versioned, "visit")} whose software gave a name. ${plural(clients.versionCount, "different name")} in all.`;
  if (part <= 50) return changed("clients", say`${plural(clients.versionCount, "kind")} of SSH software connected in the past ${plural(clients.days, "day")}.`);
  return ready("clients", say`In the past ${plural(clients.days, "day")}, ${part}% of visits came from software that calls itself ${top.label}.`, detail);
}

export function fingerprintHeading(clients) {
  if (!clients?.hassh) return missing("fingerprints", say`One program can connect from many addresses.`);
  const top = clients.hassh.reduce((a, b) => (Number(b.ips) > Number(a?.ips ?? 0) ? b : a), null);
  if (!top || top.ips < 20 || top.countries < 3) {
    return changed("fingerprints", say`${plural(clients.fingerprints, "SSH fingerprint")} in the past ${plural(clients.days, "day")}.`);
  }
  const { label, id } = clientFamily(top.client_version);
  return ready(
    "fingerprints",
    say`${n(top.ips)} addresses in ${n(top.countries)} countries share one SSH fingerprint.`,
    `In the past ${plural(clients.days, "day")}. ${id === "other" ? "" : `The software calls itself ${label}. `}A fingerprint comes from how the software opens a connection, so one program has the same one everywhere.`
  );
}

export function peerHeading(peers) {
  const total = num(peers?.total);
  if (!total) return missing("peers", say`A botnet worm brings a list of other machines with it.`);
  const core = peers.distribution?.core;
  const detail = `From ${plural(peers.lists, "list")} caught here, ${n(peers.emptyLists)} of them empty.`;
  if (!core) return changed("peers", say`A botnet worm listed ${plural(total, "other machine")}.`, detail);
  return ready("peers", say`A botnet worm listed ${plural(total, "other machine")}. ${n(core)} of them ${core === 1 ? "was" : "were"} on 15 or more of its lists.`, detail);
}

/* ------------------------------------------------------------------------ */
/* Guess                                                                     */
/* ------------------------------------------------------------------------ */

export function guessAnswer(anatomy) {
  const attempts = num(anatomy?.attempts);
  if (!attempts) return missing("guess", say`Every username and password they try is recorded.`);
  const detail = `Of ${plural(attempts, "login attempt")}, with ${plural(anatomy.pairs, "different pair")}.`;
  const same = share(anatomy.kinds?.same ?? 0, attempts);
  if (attempts < 1000 || same < 1) return changed("guess", say`${plural(attempts, "login attempt")}, with ${plural(anatomy.passwords, "different password")}.`);
  return ready("guess", say`${same}% of guesses use ${{ text: "the username again", filter: { kind: "guess", value: "same" } }} as the password.`, detail);
}

export function usernameHeading(anatomy) {
  const top = anatomy?.topUsernames?.[0];
  if (!top || !anatomy.attempts) return missing("usernames", say`The accounts they try to get into.`);
  return ready("usernames", say`${share(top.total, anatomy.attempts)}% of guesses are for the account ${top.username || "with no name"}.`);
}

export function lengthHeading(anatomy) {
  const lengths = anatomy?.lengths ?? [];
  if (!lengths.length || !anatomy.attempts) return missing("lengths", say`How long the passwords are.`);
  const top = lengths.reduce((a, b) => (b.attempts > a.attempts ? b : a));
  const long = top.length >= 20 ? "20 or more characters" : plural(top.length, "character");
  return ready("lengths", say`The most common length is ${long}, in ${share(top.attempts, anatomy.attempts)}% of guesses.`);
}

export function pairHeading(creds) {
  const rows = creds?.rows ?? [];
  const top = rows[0];
  if (!top) return missing("pairs", say`The logins they try, most tried first.`);
  // An address counts once however often it tries, so a pair not in this list
  // has fewer addresses than the last row has tries.
  const widest = rows.reduce((a, b) => (Number(b.unique_ips) > Number(a.unique_ips) ? b : a));
  const certain = rows.length >= Number(creds.total) || Number(widest.unique_ips) >= Number(rows.at(-1).total);
  const name = (r) => `${r.username || "(no username)"} / ${r.password || "(no password)"}`;
  const detail =
    widest === top || !certain
      ? `It came from ${plural(top.unique_ips, "address", "addresses")}.`
      : `It came from ${plural(top.unique_ips, "address", "addresses")}. The one tried by the most addresses, ${n(widest.unique_ips)} of them, is ${name(widest)}.`;
  return ready("pairs", say`The most common login, ${{ text: name(top), pick: pickKey("cred", top) }}, has been tried ${n(top.total)} times.`, detail);
}

/* ------------------------------------------------------------------------ */
/* Inside                                                                    */
/* ------------------------------------------------------------------------ */

export function insideAnswer(commands) {
  const rows = commands?.rows ?? [];
  const runs = rows.reduce((s, r) => s + (num(r.total) ?? 0), 0);
  if (!runs) return missing("inside", say`Every command they run is recorded.`);
  // Tagged as looking up system details and as nothing else: a dropper asks
  // for the processor too, but not to know what it reached.
  const asking = rows.reduce((s, r) => s + (r.tags?.length === 1 && r.tags[0] === "T1082" ? num(r.total) ?? 0 : 0), 0);
  const part = share(asking, runs);
  if (part > 50) {
    return ready(
      "inside",
      say`Mostly they ask ${{ text: "what kind of machine", filter: { kind: "technique", value: "T1082" } }} they have reached.`,
      `${part}% of the ${n(runs)} times the ${n(rows.length)} most common commands were run.`
    );
  }
  const top = rows.reduce((a, b) => (Number(b.total) > Number(a.total) ? b : a));
  const note = describeCommand(top.command);
  return changed(
    "inside",
    note ? say`Their most common command ${lowerFirst(note)}.` : say`They have run one command ${n(top.total)} times.`,
    note ? `It has been run ${n(top.total)} times.` : ""
  );
}

/** `summary` knows how many there are; the endpoint stops at the 20,000 run most. */
export function commandHeading(commands, summary) {
  const top = commands?.rows?.[0];
  if (!top) return missing("commands", say`The commands they run, most run first.`);
  const listed = num(commands.allTotal) ?? 0;
  const all = Math.max(num(summary?.uniqueCommands) ?? 0, listed);
  const detail = `${plural(all, "different command")} recorded.${listed && listed < all ? ` The ${n(listed)} run most can be searched here.` : ""}`;
  return ready("commands", say`One command has been run ${n(top.total)} times, by ${plural(top.unique_ips, "address", "addresses")}.`, all ? detail : "");
}

export function techniqueHeading(commands) {
  const all = num(commands?.allTotal);
  const fetching = num(commands?.counts?.T1105);
  if (!all || fetching === null) return missing("techniques", say`What the commands are for.`);
  const access = num(commands.counts.T1098) ?? 0;
  if (!fetching || all < 100) return changed("techniques", say`What ${plural(all, "command")} are for.`);
  return ready(
    "techniques",
    say`Of ${n(all)} commands, ${n(fetching)} ${fetching === 1 ? "uses" : "use"} a download program${access ? ` and ${n(access)} ${access === 1 ? "touches" : "touch"} who can log in` : ""}.`
  );
}

export function probeHeading(probes, limit = 0) {
  if (!probes?.rows) return missing("probes", say`Some of them check whether the server is real.`);
  const found = probes.rows.length;
  if (!found) return changed("probes", say`No command looks like a check for a honeypot.`);
  // The endpoint's total counts the rows it returned, not the rows there are.
  const more = limit > 0 && found >= limit ? "At least " : "";
  return ready("probes", say`${more}${plural(found, "different command")} ${found === 1 ? "looks" : "look"} like a check for a honeypot.`);
}

export function relayHeading(tunnels) {
  if (!tunnels) return missing("relay", say`Some of them only want to pass traffic through.`);
  if (!tunnels.requests) return changed("relay", say`Nobody tried to pass traffic through the server in the past ${plural(tunnels.days, "day")}.`);
  return ready(
    "relay",
    say`${plural(tunnels.sources, "address", "addresses")} tried to pass traffic through the server.`,
    `${plural(tunnels.requests, "request")} in the past ${plural(tunnels.days, "day")}, to ${plural(tunnels.destinations, "destination")}. All of them were refused.`
  );
}

/* ------------------------------------------------------------------------ */
/* Left                                                                      */
/* ------------------------------------------------------------------------ */

export function leftAnswer(files) {
  const total = num(files?.total);
  if (total === null) return missing("left", say`Every file they download is kept and looked up on VirusTotal.`);
  if (!total) return changed("left", say`No files have been caught yet.`);
  const { malicious = 0, suspicious = 0, clean = 0, notFound = 0, pending = 0 } = files.verdicts ?? {};
  const rest = [
    clean && `${n(clean)} ${clean === 1 ? "is" : "are"} flagged by no engine`,
    suspicious && `${n(suspicious)} ${suspicious === 1 ? "is" : "are"} called suspicious`,
    pending && `${n(pending)} ${pending === 1 ? "has" : "have"} not been looked up yet`,
  ].filter(Boolean);
  const others = rest.length ? ` ${rest.length === 1 ? rest[0] : `${rest.slice(0, -1).join(", ")} and ${rest.at(-1)}`}.` : "";
  const detail = `Flagged means that at least one antivirus engine on VirusTotal calls the file malware.${others}`;
  const count = plural(total, "file");
  // Looked up once, when they were caught. VirusTotal may know them by now.
  const unseen = notFound > 0 && { text: `${n(notFound)} had never been seen`, filter: { kind: "verdict", value: "notFound" } };
  if (!malicious) return changed("left", unseen ? say`${count}. VirusTotal was asked about each, and ${unseen} before.` : say`${count} caught so far.`, others.trim());
  const flagged = { text: `${n(malicious)} ${malicious === 1 ? "is" : "are"} flagged as malware`, filter: { kind: "verdict", value: "malicious" } };
  return ready("left", unseen ? say`${count}. ${flagged}, and ${unseen} by VirusTotal.` : say`${count}. ${flagged}.`, detail);
}

const YEAR = 365 * 86_400_000;

export function oldFilesHeading(files) {
  const rows = files?.rows;
  // A page of the newest files would answer for those only.
  if (!rows || rows.length < Number(files.total)) return missing("old-files", say`How long VirusTotal had known the files.`);
  const flagged = rows.filter((f) => fileVerdict(f) === "malicious");
  const dated = flagged.filter((f) => f.vt_first_submission_date && f.first_seen);
  if (!dated.length) return changed("old-files", say`None of the files flagged as malware has a date.`);
  const old = dated.filter((f) => Date.parse(f.first_seen) - Date.parse(f.vt_first_submission_date) > YEAR).length;
  const whole = dated.length === flagged.length ? `the ${n(flagged.length)} flagged files` : `the ${n(dated.length)} flagged files with a date`;
  if (!old) return changed("old-files", say`None of ${whole} had been on VirusTotal for over a year.`);
  const claim = `${n(old)} of ${whole} had been on VirusTotal for over a year when ${old === 1 ? "it" : "they"} arrived.`;
  return ready("old-files", old * 2 > dated.length ? say`Most of it is old: ${claim}` : say`${claim}`);
}

const dayOf = (ts) => String(ts ?? "").slice(0, 10);

export function serversHeading(hosts) {
  const total = num(hosts?.total);
  if (total === null) return missing("servers", say`The servers they download from.`);
  if (!total) return changed("servers", say`No download commands have been caught yet.`);
  const rows = hosts.rows ?? [];
  const once = rows.filter((h) => h.first_seen && dayOf(h.first_seen) === dayOf(h.last_seen)).length;
  const detail = "Every server named in a download command, ordinary websites included. Days are UTC.";
  if (rows.length < total || !once) return changed("servers", say`${plural(total, "server")}.`, detail);
  return ready("servers", say`${plural(total, "server")}. ${{ text: `${n(once)} of them`, filter: { kind: "lifetime", value: "one-day" } }} ${once === 1 ? "was" : "were"} seen on a single day.`, detail);
}

/**
 * File names that turn up on more than one server. The API sends at most ten
 * addresses per server, so a name can be on more of them than this says.
 */
export function sharedFileNames(hosts) {
  const byName = new Map();
  for (const h of hosts?.rows ?? []) {
    const names = new Set((h.urls ?? []).map((u) => u.replace(/[?#].*$/, "").match(/^[a-z]+:\/\/[^/]+\/(?:.*\/)?([\w.-]*[a-z0-9])$/i)?.[1]).filter(Boolean));
    for (const name of names) byName.set(name, (byName.get(name) ?? 0) + 1);
  }
  return [...byName]
    .filter(([, servers]) => servers > 1)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([name, servers]) => ({ name, servers, pick: pickKey("name", name) }));
}

/* ------------------------------------------------------------------------ */
/* Running                                                                   */
/* ------------------------------------------------------------------------ */

export function runningAnswer(now = new Date()) {
  const [first] = INCIDENTS;
  const count = INCIDENTS.length;
  const date = new Date(`${first.from}T00:00:00Z`);
  const month = date.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  // "Since August" means the last one.
  const recent = new Date(now) - date < 330 * 86_400_000;
  const since = recent ? month : `${month} ${date.getUTCFullYear()}`;
  return ready(
    "running",
    say`${WORDS[count] ?? n(count)} ${count === 1 ? "thing has" : "things have"} broken since ${since}. Here is what went wrong and what changed.`
  );
}

export function workingHeading(status, failed = false, now = Date.now()) {
  const h = headline(status, failed, now);
  if (!h) return missing("working", say`Checking the way from the honeypot to this page.`);
  if (!h.ok) return changed("working", say`${h.title}`, h.detail);
  const age = secondsSince(status.delivery?.lastEventAt, now);
  return ready("working", age === null ? say`Yes. ${h.title}` : say`Yes. The newest event arrived ${formatSpan(age)} ago.`);
}

export function historyHeading(history) {
  const s = history?.summary;
  if (!s?.medianDay) return missing("history", say`Every day since the start.`);
  const busiest = s.busiestDay;
  const detail = `${n(s.daysWithData)} of ${n(s.days)} days have data.`;
  if (!busiest || busiest.events <= s.medianDay) return changed("history", say`A typical day brings ${plural(s.medianDay, "event")}.`, detail);
  return ready(
    "history",
    say`A typical day brings ${plural(s.medianDay, "event")}. The busiest, ${{ text: formatDay(busiest.day), filter: { kind: "day", value: busiest.day } }}, brought ${n(busiest.events)}.`,
    detail
  );
}

/* ------------------------------------------------------------------------ */
/* Now, and the front page                                                   */
/* ------------------------------------------------------------------------ */

export function nowAnswer({ summary, hours } = {}) {
  const events = num(summary?.attacks24h);
  if (events === null) return missing("now", say`What the honeypot has recorded in the past 24 hours.`);
  if (!events) return changed("now", say`Nothing has been recorded in the past 24 hours.`);
  // Not summary.peakHour: that is the newest hour, not the busiest.
  const busiest = (hours ?? []).reduce((a, b) => (a && a.events >= b.events ? a : b), null);
  return ready("now", say`${plural(events, "event")} in the past 24 hours.`, busiest ? `The busiest hour began at ${formatClock(busiest.hour)}, with ${plural(busiest.events, "event")}.` : "");
}

export function breakInAnswer(featured) {
  const session = featured?.session;
  const story = summariseSession(featured?.events);
  if (!session || !story) return missing("break-in", say`A real visit, step by step.`);
  const seconds = session.duration_ms / 1000;
  const took = seconds >= 1 && !session.truncated ? `This one took ${formatSpan(Math.round(seconds))}. ` : "";
  const where = session.country_iso ? say`An address in ${{ text: countryInProse(session.country_iso), pick: pickKey("cc", session.country_iso) }}` : say`One address`;
  return ready("break-in", say`${took}${where}${story.replace(/^The attacker/, "")}`, `${commandCountText(featured)} in one visit.`);
}

/** Whole calendar months: 24 November to 24 December is one. */
const monthsBetween = (a, b) =>
  (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);

export function soFar(summary, now = Date.now()) {
  const events = num(summary?.lifetimeEvents);
  const started = Date.parse(summary?.firstEventAt ?? "");
  if (!events || Number.isNaN(started)) return missing("so-far", say`It records every connection, login attempt and command.`);
  const days = Math.max(1, Math.floor((now - started) / 86_400_000));
  const time = days < 60 ? plural(days, "day") : plural(monthsBetween(new Date(started), new Date(now)), "month");
  const size = events >= 1_000_000 ? `${(Math.floor(events / 100_000) / 10).toFixed(1).replace(/\.0$/, "")} million events` : plural(events, "event");
  return ready(
    "so-far",
    say`In ${time} it has recorded ${size}: connections, login attempts and commands from ${plural(summary.lifetimeUniqueIps, "address", "addresses")} in ${plural(summary.lifetimeCountries, "country", "countries")}.`
  );
}

export const answersFrom = (data = {}, now) => ({
  who: whoAnswer(data),
  guess: guessAnswer(data.anatomy),
  inside: insideAnswer(data.commands),
  left: leftAnswer(data.files),
  running: runningAnswer(now),
  now: nowAnswer(data),
});
