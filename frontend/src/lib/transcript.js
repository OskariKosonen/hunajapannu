import { explainLines, explainScript, startSession } from "./explain";
import { compactStep } from "./steps";
import { distinctEvents, eventKind, workedLogin } from "./visits";

/**
 * One visit as something to read: what happened, when, and what it means.
 *
 * transcriptOf(events) -> { steps, duration }
 *   duration   ms from the first event to the last
 *   steps      [{ id, at, kind, tags, ... }]  `at` in ms from the first event
 *     connection
 *     login      + username, password, worked
 *     command    + rows: [{ text, full, omitted, note }], one per step of a one-liner
 *     script     + text, unit, lines: [{ number, text, note, key }], as
 *                explainLines gives them. A one-liner of many steps is a script
 *                as well, with its steps for lines (`unit` says which).
 */

// Longer than this, or starting with #!, it is a file and not something typed.
const SCRIPT_LINES = 6;
// More steps than this in one line and they are folded like a script's lines.
const MANY_STEPS = 8;
// Of a one-liner's steps, the ones it was sent for.
const TELLING = new Set(["download", "fetch", "run", "chmod", "key", "password", "account-change", "cron", "miner", "kill", "delete", "history", "logs", "firewall", "scan"]);
const isScript = (command) => command.startsWith("#!") || command.trimEnd().split("\n").length > SCRIPT_LINES;

export function transcriptOf(events) {
  // The honeypot's own log lines, which some old visits hold, are not something
  // the attacker did.
  const rows = distinctEvents(events).filter((e) => eventKind(e) !== "note");
  if (rows.length === 0) return { steps: [], duration: 0 };

  const start = Date.parse(rows[0].timestamp);
  const worked = workedLogin(rows);
  // Each command is explained once, in order: a later one may run what an
  // earlier one fetched.
  const story = startSession();
  let lastNote = null;
  const once = (text) => {
    const note = text === lastNote ? null : text;
    if (text) lastNote = text;
    return note;
  };

  const steps = rows.map((e, i) => {
    const kind = eventKind(e);
    const step = { id: i, at: Math.max(0, Date.parse(e.timestamp) - start) || 0, kind, tags: e.tags ?? [] };
    if (kind === "login") return { ...step, username: e.username ?? "", password: e.password ?? "", worked: e === worked };
    if (kind !== "command") return step;
    if (isScript(e.command)) return { ...step, kind: "script", unit: "lines", text: e.command, lines: explainLines(e.command, story).lines };
    const parts = explainScript(e.command, story).map((s) => ({ ...s, note: once(s.text) }));
    if (parts.length > MANY_STEPS) {
      const lines = parts.map((s, n) => ({
        number: n + 1,
        text: compactStep(s.step).text,
        note: s.note,
        key: Boolean(s.note) && (s.clauses ?? []).some((c) => TELLING.has(c.kind)),
      }));
      return { ...step, kind: "script", unit: "steps", text: e.command, lines };
    }
    return { ...step, rows: parts.map((s) => ({ ...compactStep(s.step), full: s.step, note: s.note })) };
  });
  return { steps, duration: steps.at(-1).at };
}
