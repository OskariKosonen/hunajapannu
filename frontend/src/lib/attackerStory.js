import { countryName, formatNumber } from "./format";

/**
 * One address's history, told in a sentence or two.
 *
 * A profile is a page of figures, and most visitors want the sentence those
 * figures add up to: "This address in Brazil tried 412 passwords over 3 days
 * and never ran a command." Every clause here is a field from the API; a
 * field that is missing drops its clause and nothing is guessed in its place.
 */

const count = (n, one, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

// Countries whose English name takes an article: "in the Netherlands".
const WITH_ARTICLE = new Set([
  "AE", "BS", "CD", "CF", "CG", "CK", "DO", "FK", "FO", "GB", "GM", "KM", "KY", "MH", "MV", "NL",
  "PH", "SB", "SC", "TC", "US", "VG", "VI",
]);

function placePhrase(iso) {
  if (!iso) return "";
  return ` in ${WITH_ARTICLE.has(iso.toUpperCase()) ? "the " : ""}${countryName(iso)}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * " in 4 minutes", " over 3 days", or " on 2 days spread over 5 months" when
 * the address mostly stayed away: "over 151 days" would describe two visits
 * as a five-month siege.
 */
function timePhrase(from, to, activeDays) {
  const ms = new Date(to) - new Date(from);
  if (!from || !to || !Number.isFinite(ms) || ms < 0) return "";
  if (ms < MINUTE) return " in under a minute";
  // The rounded value picks the unit, so 59.7 minutes is "1 hour".
  const minutes = Math.round(ms / MINUTE);
  if (minutes < 60) return ` in ${count(minutes, "minute")}`;
  const hours = Math.round(ms / HOUR);
  if (hours < 36) return ` in ${count(hours, "hour")}`;
  const days = Math.max(2, Math.round(ms / DAY));
  const span = days < 60 ? count(days, "day") : count(Math.round(days / 30.4), "month");
  if (activeDays > 1 && activeDays * 2 < days) return ` on ${count(activeDays, "day")} spread over ${span}`;
  return ` over ${span}`;
}

/** What it did about getting in. Null when it never tried a password. */
function loginPhrase({ logins, passwords }) {
  if (!logins) return null;
  // An empty password is an attempt with no password to count.
  if (!passwords) return `made ${count(logins, "login attempt")} without a password`;
  if (passwords === 1) {
    return logins === 1 ? "tried one password" : `tried the same password ${formatNumber(logins)} times`;
  }
  // Tried again and again: attempts and passwords are both worth saying.
  if (logins >= passwords * 2) return `made ${count(logins, "login attempt")} with ${count(passwords, "password")}`;
  return `tried ${count(passwords, "password")}`;
}

function commandPhrase({ commands, sessions, sessions_with_commands: active }) {
  if (!commands) return "never ran a command";
  if (sessions > 1 && active > 0) {
    if (active === sessions) return `ran commands in ${sessions === 2 ? "both" : `all ${formatNumber(sessions)}`} of its sessions`;
    return `ran commands in ${formatNumber(active)} of its ${formatNumber(sessions)} sessions`;
  }
  return `ran ${count(commands, "command")}`;
}

/** The first sentence: what the address did here. */
function activitySentence(p) {
  const w = p.window || {};
  const who = `his address${placePhrase(p.country_iso)}`;
  const subject = w.capped ? `In its newest ${formatNumber(p.events)} events, t${who}` : `T${who}`;
  // The figures cover the window, so the time they took is the window's.
  // "Tried one password in under a minute" is not worth the minute.
  const repeated = p.logins > 1 || p.commands > 1 || p.sessions > 1;
  const when = repeated ? timePhrase(w.from ?? p.first_seen, w.to ?? p.last_seen, p.active_days) : "";
  const login = loginPhrase(p);

  if (login) return `${subject} ${login}${p.logins > 1 ? when : ""} and ${commandPhrase(p)}${p.logins > 1 ? "" : when}.`;
  if (p.commands) return `${subject} ${commandPhrase(p)}${when}.`;
  const visits = p.sessions > 1 ? `connected ${formatNumber(p.sessions)} times` : "connected once";
  return `${subject} ${visits}${p.sessions > 1 ? when : ""} and never tried to log in.`;
}

/** The most telling other thing known about it, or nothing. */
function contextSentence(p) {
  if (p.peer?.list_count) {
    return `It was also on ${count(p.peer.list_count, "peer list")} that a botnet worm brought with it.`;
  }
  if (p.tunnels?.requests) {
    const times = p.tunnels.requests === 1 ? "once" : `${formatNumber(p.tunnels.requests)} times`;
    return `It also tried ${times} to relay traffic through the server.`;
  }
  if (p.payload_host?.urls) return "Commands captured here also download files from it.";
  if (p.client?.shared_with > 0) {
    const n = p.client.shared_with;
    return `Its SSH client has the same fingerprint as ${
      n === 1 ? "one other address" : `${formatNumber(n)} other addresses`
    } seen here.`;
  }
  return "";
}

/** @returns {string} One or two sentences, or "" when there is no profile. */
export function attackerStory(profile) {
  if (!profile) return "";
  if (profile.events) return [activitySentence(profile), contextSentence(profile)].filter(Boolean).join(" ");

  // Never connected, but known from what others brought.
  const known = [];
  if (profile.peer) {
    known.push(`it was on ${count(profile.peer.list_count, "peer list")} that a botnet worm brought with it`);
  }
  if (profile.payload_host) {
    known.push(`attackers' commands download files from ${count(profile.payload_host.urls, "URL")} on it`);
  }
  if (!known.length) return "";
  const intro = `This address${placePhrase(profile.country_iso)} has never connected here, but ${known.join(", and ")}.`;
  return profile.peer ? `${intro} The worm is handed machines it has already infected.` : intro;
}
