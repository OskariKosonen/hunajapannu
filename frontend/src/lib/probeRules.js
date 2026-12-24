/**
 * What the rules of /probes (backend/lib/rules/honeypot-probes.json) look for,
 * in words. A command can match several.
 *
 *   describeProbe(rules) -> { title, also }
 *     title  what it is really about: its most telling check, as a sentence
 *     also   the rest of what it looks at, or ""
 */

import { listOf } from "./parts";

// Most telling first.
const TELLING = [
  ["explicit-honeypot-string", "Mentions honeypots by name"],
  ["hypervisor-by-name", "Looks for virtual machine software by name"],
  ["dmi-identity", "Reads who made the hardware"],
  ["virt-detection-tool", "Runs a program that can tell a virtual machine from a real one"],
  ["shell-capability-probe", "Checks which programs are installed"],
  ["writability-probe", "Tests whether files can really be written"],
  ["echo-roundtrip", "Prints a marker to see whether it comes back"],
];

const ORDINARY = {
  "cpu-inspection": "the processor",
  "kernel-inspection": "the system version",
  "uptime-inspection": "how long it has run",
  "memory-inspection": "the memory",
  "process-inspection": "the running programs",
  "filesystem-inspection": "the disks",
};

const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

export function describeProbe(rules = []) {
  const telling = TELLING.filter(([id]) => rules.includes(id)).map(([, text]) => text);
  const looks = Object.entries(ORDINARY).filter(([id]) => rules.includes(id)).map(([, text]) => text);
  // A rule added to the API since: its own name, rather than nothing.
  const unknown = rules.filter((id) => !(id in ORDINARY) && !TELLING.some(([known]) => known === id));
  if (telling.length === 0) {
    return looks.length > 0
      ? { title: `Looks at ${listOf(looks)}, all at once`, also: listOf(unknown) }
      : { title: listOf(unknown) || "Looks like a check", also: "" };
  }
  const rest = [...telling.slice(1).map(lowerFirst), ...(looks.length ? [`looks at ${listOf(looks)}`] : []), ...unknown];
  return { title: telling[0], also: rest.length ? `It also ${listOf(rest)}.` : "" };
}
