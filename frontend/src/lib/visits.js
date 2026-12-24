/**
 * What counts as what, so that no two pages count differently.
 *
 * An event is one row the honeypot stored: a connection, a login attempt or a
 * command. A visit is one session. A visit's command count is the number of
 * times something was sent to be run: a script of seventy lines pasted in one
 * go is one command, and so is `cd /tmp; wget …; ./x`. The API counts the same
 * way in /ips/<ip>, so a visit has one figure wherever it is shown.
 *
 * Exports
 *   eventKind(event)        "command" | "login" | "connection" | "note"
 *                           (a note is a line of the honeypot's own log, which
 *                           older visits have in their command field)
 *   distinctEvents(events)  without the copies of events ingested twice; order kept
 *   commandCount(visit)     { count, atLeast }. THE command count of a visit.
 *                           Takes /sessions/<id> as it comes, a list of its
 *                           events, or a row of a profile's recent_sessions
 *   commandCountText(visit) "5 commands", "1 command", "at least 480 commands"
 *   workedLogin(events)     the login that got in, or null when that is not known
 */

import { formatNumber } from "./format";

// The same lists as backend/lib/record-class.js, which explains them. A test
// compares the two.
export const LOG_LINE_PREFIXES = [
  "Remote SSH version:",
  "SSH client hassh fingerprint:",
  "Connection lost",
  "Terminal Size:",
  "login attempt [",
  "CMD: ",
  "INPUT (",
  "New connection:",
  "SFTP Uploaded file",
  "Closing TTY Log:",
  "Saved redir contents with SHA-256",
  "Saved stdin contents with SHA-256",
  "public key login attempt for",
  "public key attempt for",
  "direct-tcp connection request to",
  "reversedns:",
  "Attempt to download file(s) from URL",
  "Downloaded URL",
  "Enter new UNIX password:",
];
export const LOG_LINES = ["{}", "[]", "?"];

const isLogLine = (text) => LOG_LINES.includes(text) || LOG_LINE_PREFIXES.some((p) => text.startsWith(p));

export function eventKind(event) {
  if (event.command) return isLogLine(event.command) ? "note" : "command";
  return event.username || event.password ? "login" : "connection";
}

/**
 * Some visits were ingested more than once (one from 9 August 2026 holds
 * twelve copies of every event). A genuine re-run has another timestamp.
 */
export function distinctEvents(events) {
  const seen = new Set();
  return (events ?? []).filter((e) => {
    const key = JSON.stringify([e.timestamp, e.session_id, e.command, e.username, e.password]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function commandCount(visit) {
  const events = Array.isArray(visit) ? visit : visit?.events;
  if (Array.isArray(events)) {
    return {
      count: distinctEvents(events).filter((e) => eventKind(e) === "command").length,
      // The API stops at a number of events, so a long visit has more.
      atLeast: Boolean(visit.session?.truncated),
    };
  }
  return { count: Number(visit?.commands) || 0, atLeast: false };
}

export function commandCountText(visit) {
  const { count, atLeast } = commandCount(visit);
  return `${atLeast ? "at least " : ""}${formatNumber(count)} ${count === 1 ? "command" : "commands"}`;
}

/**
 * The API does not say which login was accepted. Running a command takes a
 * login, so the last one tried before the first command is the one that worked.
 * With no command after it, nothing is known: it may have been accepted too.
 *
 * @param {Array<object>} events one visit, oldest first
 */
export function workedLogin(events) {
  const first = events.findIndex((e) => eventKind(e) === "command");
  const at = events.findLastIndex((e, i) => i < first && eventKind(e) === "login");
  return at === -1 ? null : events[at];
}
