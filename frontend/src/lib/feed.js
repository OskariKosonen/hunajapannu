/**
 * The live feed as people instead of rows.
 *
 * /latest is a list of events, and one busy bot fills all of it: thirty rows,
 * one address, 1.2 seconds. Here every address in the list is one entry, with
 * its visits inside.
 *
 * Exports
 *   groupFeed(events, { limit }) -> { groups, window }
 *     events  /latest as it comes, newest first
 *     limit   how many were asked for. Fewer coming back means that is all
 *             there is, and only then are the figures totals.
 *   groups, the address heard from last first:
 *     { key, ip, country_iso, city, asn, org, lastAt, firstAt, events,
 *       visits: [{ session_id, startedAt, lastAt, events, commands, logins,
 *                  begun, worked }],      newest first; `begun` means that its
 *                                         start is in the list
 *       visitCount, commandCount, loginCount,
 *       atLeast        true when a visit began before the list does, so the
 *                      command and login counts are floors
 *       lastCommand    { command, session_id, timestamp, note } or null
 *       login          { username, password, session_id, worked, text } or null;
 *                      the login that got in if there was one, or the newest
 *       sentence }     "Got in and ran 22 commands in 31 visits."
 *   window:
 *     { events, addresses, from, to, complete, text }
 *                      text: "The newest 200 events, over 3 minutes."
 */

import { describeCommand, startSession } from "./explain";
import { formatNumber } from "./format";
import { formatSpan } from "./status";
import { commandCount, distinctEvents, eventKind, workedLogin } from "./visits";

const count = (n, one, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;
const times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${formatNumber(n)} times`);

/** Values in order of first appearance, keyed by a field. */
function groupBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

/** @param {Array<object>} events one session, newest first */
function visitOf(session_id, events, complete) {
  const inOrder = [...events].reverse();
  return {
    session_id,
    startedAt: inOrder[0].timestamp,
    lastAt: events[0].timestamp,
    events: events.length,
    commands: commandCount(events).count,
    logins: events.filter((e) => eventKind(e) === "login").length,
    // Every visit opens with its connection. One that opens with anything
    // else was under way when the list begins.
    begun: complete || eventKind(inOrder[0]) === "connection",
    worked: workedLogin(inOrder),
  };
}

function sentenceFor({ visitCount, commandCount: commands, loginCount: logins, atLeast, visits }) {
  const floor = atLeast ? "at least " : "";
  const visited = visitCount === 1 ? "" : ` in ${count(visitCount, "visit")}`;
  if (commands > 0) {
    // Running something takes a login, but the login may be older than the list.
    const got = visits.some((v) => v.worked) ? "Got in and ran" : "Ran";
    return `${got} ${floor}${count(commands, "command")}${visited}.`;
  }
  if (logins > 0) return `Tried to log in ${floor}${times(logins)}${visited} and has not run a command.`;
  return visitCount === 1 ? "Connected without trying to log in." : `Connected ${times(visitCount)} without trying to log in.`;
}

function lastCommandOf(events) {
  const newest = events.find((e) => eventKind(e) === "command");
  if (!newest) return null;
  // Told what the visit's earlier commands did, it can say "the downloaded
  // file" instead of a file.
  const story = startSession();
  let note = null;
  for (const e of [...events].reverse()) {
    if (e.session_id !== newest.session_id || eventKind(e) !== "command") continue;
    note = describeCommand(e.command, story);
    if (e === newest) break;
  }
  return { command: newest.command, session_id: newest.session_id, timestamp: newest.timestamp, note };
}

function loginOf(events, visits) {
  const won = visits.find((v) => v.worked)?.worked;
  const login = won ?? events.find((e) => eventKind(e) === "login");
  if (!login) return null;
  return {
    username: login.username,
    password: login.password,
    session_id: login.session_id,
    worked: Boolean(won),
    // Without a command after it, nothing says whether it was refused.
    text: won ? "Got in with this login." : "Tried this login and has not run a command with it.",
  };
}

function groupOf(ip, events, complete) {
  const visits = [...groupBy(events, (e) => e.session_id ?? null)].map(([id, own]) => visitOf(id, own, complete));
  const known = events.find((e) => e.country_iso || e.asn) ?? events[0];
  const group = {
    key: ip ?? "unknown",
    ip,
    country_iso: known.country_iso ?? null,
    city: known.city ?? null,
    asn: known.asn ?? null,
    org: known.org ?? null,
    lastAt: events[0].timestamp,
    firstAt: events.at(-1).timestamp,
    events: events.length,
    visits,
    visitCount: visits.length,
    commandCount: visits.reduce((n, v) => n + v.commands, 0),
    loginCount: visits.reduce((n, v) => n + v.logins, 0),
    atLeast: visits.some((v) => !v.begun),
    lastCommand: lastCommandOf(events),
    login: loginOf(events, visits),
  };
  return { ...group, sentence: sentenceFor(group) };
}

function windowOf(events, groups, complete) {
  const base = { events: events.length, addresses: groups.length, complete, from: null, to: null };
  if (!events.length) return { ...base, text: "No events yet." };
  const from = events.at(-1).timestamp;
  const to = events[0].timestamp;
  const seconds = (Date.parse(to) - Date.parse(from)) / 1000;
  const over = !Number.isFinite(seconds) || events.length === 1 ? "" : seconds < 1 ? ", within one second" : `, over ${formatSpan(seconds)}`;
  const which = complete ? `All ${count(events.length, "event")}` : `The newest ${events.length === 1 ? "event" : count(events.length, "event")}`;
  return { ...base, from, to, text: `${which}${over}.` };
}

export function groupFeed(rows, { limit = 0 } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const complete = limit > 0 && list.length < limit;
  // Sorted here as well: two events of one instant can come in either order,
  // and a replayed log arrives late. The sort is stable, so ties keep theirs.
  const events = distinctEvents(list).sort((a, b) => (a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : 0));
  const groups = [...groupBy(events, (e) => e.src_ip ?? null)].map(([ip, own]) => groupOf(ip, own, complete));
  return { groups, window: windowOf(events, groups, complete) };
}
