/**
 * The visitor's own visit to the simulated server, kept outside the page.
 *
 * Opening an attacker, or going Back, takes the Try it page away. What was
 * typed has to be there on return, so it lives here for as long as the site is
 * open. In memory and nowhere else: a slip of the keyboard, a password say,
 * should not outlive the tab.
 *
 *   subscribe, currentVisit    for useSyncExternalStore, see hooks/useVisit.js
 *   logIn({ username, attempts, pairs })
 *   runLine(line, techniques)  one command, and asks how often bots run it
 *   finish(), startOver()
 */

import { API } from "../api";
import { describeCommand } from "../explain";
import { techniquesIn } from "./guide";
import { lookupCommand } from "./lookup";
import { createMachine, promptOf, run } from "./run";

/**
 * login      { username, attempts, pairs }, or null before it. Never the password.
 * entries    [{ id, at, prompt, line, output, meaning, tags, found }], `at` in ms
 *            since the login; `found` is undefined while asked for, null if that failed
 * programs   known programs used so far
 * finishedAt ms since the login, or null
 */
const EMPTY = { login: null, machine: null, startedAt: 0, entries: [], programs: [], finishedAt: null };

let visit = EMPTY;
let nextId = 0;
const listeners = new Set();
// Answers by command, so repeating one does not ask again.
const answers = new Map();

const change = (changes) => {
  visit = { ...visit, ...changes };
  listeners.forEach((tell) => tell());
};

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const currentVisit = () => visit;

export function logIn(login) {
  const now = Date.now();
  change({ ...EMPTY, login, startedAt: now, machine: createMachine(login.username, now) });
}

function ask(line, programs) {
  const known = answers.get(line);
  if (known) return known;
  const answer = lookupCommand(API.COMMAND_LOOKUP, line, programs).catch(() => {
    answers.delete(line);
    return null;
  });
  answers.set(line, answer);
  return answer;
}

export function runLine(line, techniques) {
  const now = Date.now();
  const result = run(visit.machine, line, now);
  const id = nextId++;
  const at = now - visit.startedAt;
  const entry = {
    id,
    at,
    prompt: promptOf(visit.machine),
    line,
    output: result.output,
    meaning: describeCommand(line),
    tags: techniquesIn(line, techniques),
    found: undefined,
  };
  change({
    machine: result.state,
    entries: [...visit.entries, entry],
    programs: [...new Set([...visit.programs, ...result.programs])],
    ...(result.exited && { finishedAt: at }),
  });
  ask(line, result.programs).then((found) =>
    // By id, so that an answer to a visit since started over finds nothing.
    change({ entries: visit.entries.map((e) => (e.id === id ? { ...e, found } : e)) })
  );
}

export const finish = () => change({ finishedAt: Date.now() - visit.startedAt });

export function startOver() {
  answers.clear();
  change(EMPTY);
}
