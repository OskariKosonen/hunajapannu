/**
 * Comparing a typed command with what bots really ran.
 *
 * The command is hashed here and only the hash is sent, with the name of the
 * program if the simulated shell knows it. Something typed by mistake, a
 * password say, therefore never leaves the page.
 */

import { buildUrl } from "../../hooks/useApi";
import { formatNumber } from "../format";
import { sha256Hex } from "../passwords";

// The one rule of the server's command templates that is worth applying to a
// typed command: the same download from any address. backend/test/
// command-lookup.test.js holds the two sides together.
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

// "cd /tmp && wget …" is about the wget.
const PASSING = new Set(["cd", "echo", "export", "sudo", "nohup", "true", "sleep", "help", "clear"]);

/** The program a line is about, out of those the shell recognised in it. */
export const mainProgram = (programs) => programs.find((p) => !PASSING.has(p)) ?? null;

/**
 * @param {string} endpoint
 * @param {string} line        as typed
 * @param {string[]} programs  from run()
 * @returns {Promise<{ exact: object|null, template: object|null, program: object|null }>}
 */
export async function lookupCommand(endpoint, line, programs) {
  const command = line.trim();
  const template = command.replace(IPV4, "<IP>");
  const res = await fetch(
    buildUrl(endpoint, {
      sha256: await sha256Hex(command),
      template: template === command ? null : await sha256Hex(template),
      program: mainProgram(programs),
    })
  );
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

const times = (n) => (n === 1 ? "once" : `${formatNumber(n)} times`);

/** The comparison in a sentence. */
export function compareText(found) {
  const { exact, template, program } = found;
  if (exact && exact.total >= (template?.total ?? 0)) {
    return `Bots have run exactly this ${times(exact.total)}, from ${formatNumber(exact.unique_ips)} ${
      exact.unique_ips === 1 ? "address" : "addresses"
    }.`;
  }
  if (template) return `Bots have run this ${times(template.total)}, with other addresses in it.`;
  // The total covers the most-run commands, not every one ever seen.
  if (program?.total > 0) return `No bot has run exactly this, but they have used ${program.name} at least ${times(program.total)}.`;
  return "No bot has run exactly this here.";
}

/** The same, short enough for a table cell. */
export function compareShort(found) {
  if (!found) return "not looked up";
  const { exact, template, program } = found;
  const best = Math.max(exact?.total ?? 0, template?.total ?? 0);
  if (best) return times(best);
  return program?.total > 0 ? `never; ${program.name} ${formatNumber(program.total)}+ times` : "never";
}
