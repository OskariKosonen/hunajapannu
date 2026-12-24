import { coverage, runsOf } from "./history";

/**
 * What has broken in production, once, for every page that mentions it: the
 * list, the numbers on the year chart and the numbers on the pipeline.
 *
 * Exports
 *   INCIDENTS              oldest first, `number` 1, 2, 3… in date order
 *     { id, number, from, to, step, title, outcome, happened, changed, commit,
 *       ifMissing?, ifComplete? }
 *     from/to    UTC days, like the chart; the same day twice for one day
 *     step       a PIPELINE_STEPS id: where it happened
 *     happened, changed, outcome   prose; `backticks` mark code, see proseParts
 *     commit     short hash; commitUrl(commit) links it
 *   KNOWN_GAPS             days with nothing stored that no incident covers, not numbered
 *     { id, from, to, title, happened, cause }   cause: a few words, or that it is unknown
 *   PIPELINE_STEPS         [{ id, label }] in the order an event passes them
 *   incidentList(days)     everything for the page, newest first: incidents and
 *                          gaps, each with `kind: "incident" | "gap"`. Gaps come
 *                          from the series when it is loaded, so a hole nobody
 *                          wrote down still shows up, with its cause unknown.
 *   uncoveredGaps(days)    the gap entries alone
 *   evidenceFor(incident, days)  what the stored days say about it: a sentence, or ""
 *   incidentsAtStep(step)  the incidents to number on one pipeline step
 *   commitUrl(commit)
 *   proseParts(text)       [{ text, code: boolean }]
 *
 * Every date and figure is from the commit that fixed the thing (8a4cbdc and
 * e76bcc9, 3223ff8, ab0b967, 5edc99f and c32a67b, 484ede7 and df68a20,
 * 8128102, b357806). The numbers are by date, so a new incident goes last and
 * the old ones keep theirs.
 *
 * Whether an outage left a hole is not written here, because it depends on
 * what was replayed afterwards and that can still change. evidenceFor() reads
 * it off the data, so the text can never contradict the chart above it.
 */

export const PIPELINE_STEPS = [
  { id: "honeypot", label: "Honeypot" },
  { id: "forwarder", label: "Forwarder" },
  { id: "api", label: "API" },
  { id: "database", label: "Database" },
  { id: "site", label: "This site" },
];

const RECORDS = [
  {
    id: "cloudflare-403",
    from: "2026-08-11",
    to: "2026-08-15",
    // Refused on the way from the forwarder, before the API saw anything.
    step: "forwarder",
    title: "Deliveries refused for four days",
    outcome: "Three missing days restored in December",
    happened:
      "Every service looked healthy, but Cloudflare had started returning 403 to the default Python-urllib User-Agent, so every batch was refused before it reached the API.",
    changed:
      "Fixed the header, then added a health check on the age of the newest event and a watchdog that polls it. The forwarder also follows rotated logs now, which it did not then.",
    commit: "8a4cbdc",
    ifMissing:
      "Cowrie had rotated its log several times by the time deliveries resumed, and the forwarder did not follow rotated files yet. It does now.",
    ifComplete:
      "The forwarder did not follow rotated logs yet, so three days were skipped. They were restored in December from the logs on the Raspberry Pi.",
  },
  {
    id: "green-deploy",
    from: "2026-08-12",
    to: "2026-08-12",
    step: "database",
    title: "A green deploy over a failed migration",
    outcome: "One endpoint served an empty table for days",
    happened:
      'The deploy script ended with `|| echo "(skipped/failed)"`, so a migration that failed still reported success.',
    changed:
      "A failed migration fails the deploy and restores the previous revision. CI checks what the API returns, not only that it answers.",
    commit: "3223ff8",
  },
  {
    id: "long-command",
    from: "2026-09-06",
    to: "2026-09-06",
    step: "database",
    title: "Twelve hours stuck on one long command",
    outcome: "Events delayed, then delivered",
    happened:
      "An attacker sent a 4,792-byte command. The table was indexed on the command text and a PostgreSQL btree entry stops at about 2.7 kB, so the insert failed, the whole batch rolled back, and the forwarder retried it every minute.",
    changed: "The table is keyed on `sha256(command)`, which has no length limit.",
    commit: "c32a67b",
    ifComplete: "The events waited in the log on the Raspberry Pi and were delivered after the fix.",
  },
  {
    id: "migration-disk-full",
    from: "2026-09-22",
    to: "2026-09-22",
    step: "database",
    title: "A migration filled the disk",
    outcome: "API down until the database was started by hand",
    happened:
      "Updating 1.6 million rows in one migration took PostgreSQL to 100% disk. Every UPDATE writes a new row version, and two partial indexes on the column blocked HOT updates.",
    changed:
      "Large rewrites moved out of the deploy, and dropping those indexes first took the extra disk use from 176 MB per 75,000 rows to zero. Free space is now monitored.",
    commit: "df68a20",
  },
  {
    id: "disk-full",
    from: "2026-10-22",
    to: "2026-11-03",
    step: "database",
    title: "A full disk stopped the database for twelve days",
    outcome: "Missing days restored from the Pi's own logs",
    happened:
      "The CI runner updated itself on a disk that was already low. PostgreSQL stopped, its one restart failed and nothing tried again. The alert opened an issue, then every later run passed because the issue was already open.",
    changed:
      "PostgreSQL restarts itself, old runner files are removed daily, the disk alert leaves days instead of an hour, and an open incident now reminds once a day.",
    commit: "8128102",
    ifComplete: "The missing days were replayed afterwards from the logs on the Raspberry Pi, so the chart has no gap here.",
  },
  {
    id: "size-limit",
    from: "2026-11-13",
    to: "2026-11-13",
    step: "forwarder",
    title: "291 events stuck behind a size limit",
    outcome: "Nothing lost, six weeks late",
    happened:
      "One attacker sent 260 commands of 100 kB each within two minutes. Batches were limited by row count, so eight of them grew past the 1 MB that nginx accepts and were set aside.",
    changed: "Batches are now limited by size as well, and the replay splits the ones already set aside.",
    commit: "b357806",
  },
];

export const INCIDENTS = RECORDS.map((r, i) => ({
  ...r,
  number: i + 1,
}));

// What is known about a gap, by its exact days: a longer or a different hole
// is another event, and says that nobody has explained it.
const REASONS = {
  "2026-07-28/2026-08-08": "The Raspberry Pi was offline",
};

const gapEntry = (from, to) => {
  const reason = REASONS[`${from}/${to}`];
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return {
    id: `gap-${from}`,
    from,
    to,
    title: `${spell(days)} ${days === 1 ? "day" : "days"} without data`,
    happened: reason ? `${reason}, so nothing was recorded.` : "No events are stored for these days, and the cause is unknown.",
    cause: reason ?? "The cause is unknown",
  };
};

const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const spell = (n) => WORDS[n] ?? String(n);

export const KNOWN_GAPS = [gapEntry("2026-07-28", "2026-08-08")];

/** Runs of empty days that no incident covers, oldest first. */
export function uncoveredGaps(days) {
  if (!days?.length) return KNOWN_GAPS;
  // Today is still filling up. No event yet is not an outage.
  const finished = days.slice(0, -1);
  // An incident explains its own days only. A gap it does not wholly cover has
  // days nobody accounted for, and those stay on the list.
  const covered = (day) => INCIDENTS.some((i) => day >= i.from && day <= i.to);
  return runsOf(
    finished.map((d) => ({ ...d, state: d.state === "empty" && !covered(d.day) ? "gap" : "other" })),
    "gap"
  ).map(({ start, end }) => gapEntry(finished[start].day, finished[end].day));
}

export function incidentList(days) {
  return [
    ...INCIDENTS.map((i) => ({ ...i, kind: "incident" })),
    ...uncoveredGaps(days).map((g) => ({ ...g, kind: "gap" })),
  ].sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : (b.number ?? 0) - (a.number ?? 0)));
}

export function evidenceFor(incident, days) {
  if (!days?.length) return "";
  const { state } = coverage(incident, days);
  return (state === "missing" ? incident.ifMissing : state === "complete" ? incident.ifComplete : "") ?? "";
}

export const incidentsAtStep = (step) => INCIDENTS.filter((i) => i.step === step);

export const commitUrl = (commit) => `https://github.com/OskariKosonen/hunajapannu/commit/${commit}`;

export const proseParts = (text) =>
  text
    .split(/(`[^`]+`)/)
    .filter(Boolean)
    .map((part) => (part.startsWith("`") ? { text: part.slice(1, -1), code: true } : { text: part, code: false }));
