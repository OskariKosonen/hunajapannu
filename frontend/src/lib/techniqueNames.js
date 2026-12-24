import { shortTechniqueName } from "../hooks/useCatalogue";

/**
 * ATT&CK techniques in plain words, the code second.
 *
 * Exports
 *   techniqueInfo(id, catalogueEntry?) -> { id, name, explanation }
 *     name         "Brings in tools from elsewhere"
 *     explanation  one sentence on what a command with this tag does
 *     An id this file does not know gets the API's own name and description,
 *     and then the bare id, so a technique added to the API still shows.
 *   TECHNIQUES     { [id]: { name, explanation } }
 *
 * The API tags a command when it matches a pattern (backend/lib/mitre.js), and
 * some of those are broader than the technique's official definition. The
 * sentences describe what the patterns catch, which is what the tag is
 * evidence of. T1490 is the one to know about: officially it is "Inhibit System
 * Recovery", and here it marks deleting and overwriting.
 */

export const TECHNIQUES = {
  T1082: {
    name: "Looks up system details",
    explanation: "Asks what kind of machine this is: its operating system, processor, memory, disk or running programs.",
  },
  T1059: {
    name: "Runs a script",
    explanation: "Hands commands to a shell or a scripting language, such as bash, Python or Perl.",
  },
  T1105: {
    name: "Brings in tools from elsewhere",
    explanation: "Uses a download program, such as wget or curl, to fetch something from another server.",
  },
  T1098: {
    name: "Changes who can log in",
    explanation: "Touches the SSH keys or passwords that decide who gets in, or the locks on the files that hold them.",
  },
  T1562: {
    name: "Clears obstacles away",
    explanation: "Stops running programs, deletes files or empties the list of blocked addresses.",
  },
  T1490: {
    name: "Deletes or overwrites",
    explanation: "Deletes folders, unlocks protected files or copies raw data over others.",
  },
  T1021: {
    name: "Connects to other machines",
    explanation: "Uses SSH or Telnet, the programs for logging in to another machine.",
  },
  T1595: {
    name: "Scans for other machines",
    explanation: "Looks for other machines or looks up addresses, with programs such as nmap, masscan or dig.",
  },
};

const sentence = (text) => {
  const t = text.trim();
  return t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}` : "";
};

export function techniqueInfo(id, entry) {
  if (Object.hasOwn(TECHNIQUES, id)) return { id, ...TECHNIQUES[id] };
  return { id, name: shortTechniqueName(entry?.name) || id, explanation: sentence(entry?.description ?? "") };
}
