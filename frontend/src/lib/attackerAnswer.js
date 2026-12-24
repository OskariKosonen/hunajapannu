/**
 * The answer to "Who is 203.0.113.7?", from the address's profile.
 *
 * Exports
 *   attackerAnswer(profile, { ip, notFound }) -> { kind, parts, text, more } | null
 *     profile   /ips/<ip>, or null
 *     notFound  true when the API answered 404
 *     kind      "guesser" | "visitor"  tried logins; ran commands
 *               "scanner"              connected and nothing else
 *               "mentioned"            never here, known from a peer list or as
 *                                      a download server
 *               "unknown" | "private"  nothing known; not an internet address
 *     parts     one or two sentences for the heading (lib/parts.js), with the
 *               country and a single username and password as picks
 *     more      what else is known, as sentences to put under it
 *     Null while there is neither a profile nor a 404.
 *
 * Every clause is a field of the profile, worded by lib/attackerStory.js. It
 * says "visits" for sessions. When only the newest events were read, the
 * figures are said to be theirs, and "never" is not used.
 */

import { contextSentences, loginPhrase, timePhrase } from "./attackerStory";
import { countryInProse, formatNumber } from "./format";
import { formatDay } from "./history";
import { isPrivateIp } from "./ip";
import { plural, say, textOf } from "./parts";
import { pickKey } from "./pickKey";

const answer = (kind, parts, more = []) => ({ kind, parts, text: textOf(parts), more });

const times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${formatNumber(n)} times`);

const subject = (noun, iso) =>
  iso ? say`${noun} in ${{ text: countryInProse(iso), pick: pickKey("cc", iso) }}` : say`${noun}`;

const NAMEABLE = /^[\x21-\x7e]{1,24}$/;

/** The one pair an address used, when it used one and it can be printed. */
function onlyPair(p) {
  if (p.credential_pairs !== 1 || !p.passwords) return null;
  const c = p.top_credentials?.[0];
  if (!c || !NAMEABLE.test(c.username ?? "") || !NAMEABLE.test(c.password ?? "")) return null;
  return { text: `${c.username} / ${c.password}`, pick: pickKey("cred", c) };
}

function peerSentence(peer) {
  const of = peer.lists >= peer.list_count ? `${formatNumber(peer.list_count)} of the ${plural(peer.lists, "peer list")}` : plural(peer.list_count, "peer list");
  return `It is on ${of} that a botnet worm brought here.`;
}

function mentioned(p) {
  const hosted = p.payload_host?.urls;
  const who = subject(hosted ? "A server" : "An address", p.country_iso);
  if (!hosted) return answer("mentioned", say`${who} that has never connected here. ${peerSentence(p.peer)}`, ["The worm is handed machines it has already infected."]);
  return answer(
    "mentioned",
    say`${who} that attackers download from. It has never connected here itself, but commands captured here point to ${plural(hosted, "URL")} on it.`,
    p.peer ? [peerSentence(p.peer)] : []
  );
}

/** "tried 412 passwords over 3 days", with a lone pair named. */
function guessed(p, when) {
  const pair = onlyPair(p);
  if (!pair) return say`${loginPhrase(p)}${when}`;
  return p.logins === 1 ? say`tried ${pair}` : say`tried ${pair} ${times(p.logins)}${when}`;
}

function visitor(p, who, when) {
  const { sessions, sessions_with_commands: active, commands, logins } = p;
  const every = active === sessions;
  const pair = onlyPair(p);

  if (sessions <= 1) {
    const ran = `ran ${plural(commands, "command")}`;
    if (!logins) return say`${who} that ${ran}${when}.`;
    if (logins === 1) return pair ? say`${who} that got in with ${pair} on its first try and ${ran}.` : say`${who} that got in on its first try and ${ran}.`;
    return say`${who} that ${guessed(p, when)} and ${ran}.`;
  }
  const ran = every ? "ran commands every time" : `ran commands in ${formatNumber(active)} of them`;
  if (pair) return say`${who} that has only ever used ${pair}. It came ${times(sessions)}${when} and ${every ? ran : `ran commands on ${formatNumber(active)} of those visits`}.`;
  if (!logins) return say`${who} that came ${times(sessions)}${when} and ${every ? ran : `ran commands on ${formatNumber(active)} of those visits`}.`;
  // The time it took goes underneath: with two figures here already, a third
  // makes the heading a list.
  const tried = p.passwords > 1 ? `tried ${plural(p.passwords, "password")}` : loginPhrase(p);
  return say`${who} that ${tried} in ${plural(sessions, "visit")} and ${ran}.`;
}

/** Only the newest events were read: identity first, then what they show. */
function capped(p, who) {
  const since = p.first_seen ? ` that has been coming since ${formatDay(p.first_seen.slice(0, 10))}` : "";
  const did = p.logins ? loginPhrase(p) : `connected ${times(p.sessions)}`;
  const ran = p.commands ? `ran ${plural(p.commands, "command")}` : "ran no command";
  return answer(
    p.commands ? "visitor" : p.logins ? "guesser" : "scanner",
    say`${who}${since}. In its newest ${formatNumber(p.events)} events it ${did} and ${ran}.`,
    contextSentences(p)
  );
}

export function attackerAnswer(profile, { ip = profile?.ip, notFound = false } = {}) {
  if (!profile) {
    if (ip && isPrivateIp(ip)) return answer("private", say`An address used inside private networks. It means nothing outside the network it is in, so it cannot show up here.`);
    if (!notFound) return null;
    return answer("unknown", say`An address that has never been here. No peer list and no download command captured here names it either.`);
  }
  if (!profile.events) {
    if (profile.payload_host?.urls || profile.peer) return mentioned(profile);
    return attackerAnswer(null, { ip, notFound: true });
  }

  const p = { sessions: 1, sessions_with_commands: 0, ...profile };
  const who = subject("An address", p.country_iso);
  if (p.window?.capped) return capped(p, who);

  const repeated = p.logins > 1 || p.commands > 1 || p.sessions > 1;
  const when = repeated ? timePhrase(p.window?.from ?? p.first_seen, p.window?.to ?? p.last_seen, p.active_days) : "";
  const more = contextSentences(p);

  if (p.commands) {
    const parts = visitor(p, who, when);
    const timed = !when || textOf(parts).includes(when);
    return answer("visitor", parts, timed ? more : [`All of this happened${when}.`, ...more]);
  }
  if (p.logins) return answer("guesser", say`${who} that ${guessed(p, when)} and never ran a command.`, more);
  return answer("scanner", say`${who} that connected ${times(p.sessions || 1)}${when} and never tried to log in.`, more);
}
