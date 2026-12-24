import { formatBytes, formatClock, formatDate, formatNumber } from "./format";
import { GITHUB } from "./site";

/**
 * Turns the status endpoint's codes and seconds into sentences.
 *
 * Exports
 *   formatSpan(seconds), secondsSince(ts, now)
 *   headline(status, failed, now)   the whole pipeline in one sentence
 *   stepReadings(status, { failed, now })   every figure, by pipeline step
 */

const UNITS = [
  [86_400, "day"],
  [3_600, "hour"],
  [60, "minute"],
  [1, "second"],
];

/** 3700 -> "1 hour", 176400 -> "2 days". One unit: nobody needs the minutes of a month. */
export function formatSpan(seconds) {
  const s = Number(seconds);
  if (seconds == null || !Number.isFinite(s) || s < 0) return "—";
  const [size, name] = UNITS.find(([u]) => s >= u) ?? UNITS[UNITS.length - 1];
  const n = Math.floor(s / size);
  return `${n} ${name}${n === 1 ? "" : "s"}`;
}

/** Seconds between two instants, never negative. */
export const secondsSince = (ts, now) => {
  const t = ts ? Date.parse(ts) : NaN;
  return Number.isNaN(t) ? null : Math.max(0, (now - t) / 1000);
};

// In order of importance: the first one present is the headline.
const PROBLEMS = {
  "database-down": {
    headline: "The database is not answering.",
    detail:
      "The honeypot keeps recording on the Raspberry Pi in the meantime, and delivers what it has collected once the database is back.",
  },
  "events-stale": {
    headline: "No new events are arriving.",
    detail:
      "Attacks normally come in around the clock, so something between the honeypot and the database is not working. Whatever is recorded in the meantime is delivered afterwards.",
  },
  "clock-skewed": {
    headline: "Events are arriving with the wrong time.",
    detail: "The clock on the Raspberry Pi and the clock on the server disagree.",
  },
  "heartbeat-late": {
    headline: "The Raspberry Pi has stopped reporting on itself.",
    detail: "Events are still arriving, so the honeypot is running. Only its health reports are missing.",
  },
  "disk-low": {
    headline: "The server is running low on disk space.",
    detail: "Everything still works. The database stops if the disk fills up, so this needs attention.",
  },
};

/**
 * One sentence for the whole pipeline, and one line under it.
 *
 * @param {object|null} status  the endpoint's answer
 * @param {boolean} failed      the endpoint could not be reached
 */
export function headline(status, failed, now) {
  if (!status) {
    return failed
      ? {
          ok: false,
          title: "The API is not responding.",
          detail:
            "It is what this page asks, so there is nothing more to show until it is back. The honeypot does not depend on it and keeps recording.",
        }
      : null;
  }
  const problems = Object.keys(PROBLEMS).filter((code) => status.problems?.includes(code));
  // A late heartbeat only means "just the reports" while events still arrive.
  const relevant = problems.includes("events-stale") ? problems.filter((c) => c !== "heartbeat-late") : problems;
  if (relevant.length > 0) {
    const [first, ...rest] = relevant.map((c) => PROBLEMS[c]);
    return { ok: false, title: first.headline, detail: [first.detail, ...rest.map((p) => p.headline)].join(" ") };
  }
  if (status.state !== "ok") {
    return { ok: false, title: "Something is not working.", detail: "The details below say where." };
  }
  const age = secondsSince(status.delivery?.lastEventAt, now);
  return {
    ok: true,
    title: "Everything is working.",
    detail: age == null ? "" : `The newest attack was recorded ${formatSpan(age)} ago.`,
  };
}

const percent = (v) => (v == null ? "—" : `${Math.round(v)}%`);
const batches = (n) => (n == null ? "—" : n === 0 ? "none" : `${formatNumber(n)} ${n === 1 ? "batch" : "batches"}`);

/**
 * Every figure of the status endpoint at the pipeline step it belongs to, each
 * with what it means and what would be bad. For somebody who has never run one.
 *
 * Until the first answer the same rows come back with a value of null, so the
 * page can hold their place. A dash is a figure that could not be read, which
 * is not the same as zero.
 *
 * @returns {Record<string, { text: string, rows: Array<{
 *   label: string, value: string|null, note?: string, href?: string, fault?: boolean }> }>}
 *   by PIPELINE_STEPS id. `text` stands in for rows that nothing is known about.
 */
export function stepReadings(status, { failed = false, now = Date.now() } = {}) {
  const gone = failed ? [{ label: "Status", value: "not responding", note: "The rest can only be read through it.", fault: true }] : [];
  if (failed && !status) {
    const none = { text: "", rows: [] };
    return { honeypot: none, forwarder: none, api: { text: "", rows: gone }, database: none, site: none };
  }

  const { sensor, delivery, api, database } = status ?? {};
  const has = (code) => Boolean(status?.problems?.includes(code));
  const s = sensor?.latest;
  // Values are worked out only once there is something to work them out from.
  const value = (from, text) => (status ? text(from ?? {}) : null);
  const ago = (ts) => {
    const seconds = secondsSince(ts, now);
    return seconds == null ? "—" : `${formatSpan(seconds)} ago`;
  };

  const silent = status && !s;
  const fullDay = secondsSince(sensor?.reportingSince, now) >= 86_400;
  const limit = formatSpan(delivery?.staleAfterSeconds ?? 1800);
  const skew = delivery?.lastEventAgeSeconds < 0 ? -delivery.lastEventAgeSeconds : 0;

  return {
    honeypot: {
      text: !silent
        ? ""
        : sensor?.state === "unknown"
          ? "Its health reports cannot be read right now."
          : `No health report from it yet. It sends one every five minutes, starting when its own software is next updated.${
              delivery?.stale === false ? " Events from it are arriving, so the honeypot itself is running." : ""
            }`,
      rows: silent
        ? []
        : [
            {
              label: "Last report",
              value: value(s, (l) => ago(l.at)),
              note: has("heartbeat-late")
                ? "Late. One is due every five minutes."
                : fullDay && sensor.heartbeats24h != null
                  ? `${formatNumber(sensor.heartbeats24h)} in the past day. One every five minutes makes 288.`
                  : "It sends one every five minutes.",
              fault: has("heartbeat-late"),
            },
            { label: "No restart for", value: value(s, (l) => formatSpan(l.uptimeSeconds)) },
            {
              label: "Temperature",
              value: value(s, (l) => (l.cpuTempC == null ? "—" : `${l.cpuTempC.toFixed(1)} °C`)),
              note: "The processor slows itself down at 80 °C.",
            },
            {
              label: "Load",
              value: value(s, (l) => (l.load1 == null ? "—" : `${l.load1.toFixed(2)}${l.cpuCount ? ` of ${l.cpuCount}` : ""}`)),
              note: "Processor cores that are busy, averaged over a minute.",
            },
            { label: "Memory in use", value: value(s, (l) => percent(l.memUsedPercent)) },
            {
              label: "Storage in use",
              value: value(s, (l) => percent(l.diskUsedPercent)),
              note: "The system and the honeypot's own logs.",
            },
          ],
    },
    forwarder: {
      text: silent ? "What it has waiting comes with the health reports." : "",
      rows: silent
        ? []
        : [
            {
              label: "Waiting to be sent",
              value: value(s, (l) => formatBytes(l.backlogBytes)),
              note: "Not confirmed yet. It grows while the server cannot be reached and drains by itself afterwards.",
            },
            {
              label: "Set aside",
              value: value(s, (l) => batches(l.deadletterBatches)),
              note: "Batches the server refused. They are kept and sent again after a fix, so one cannot hold up the rest.",
            },
            ...(status && !s.lastDeliveryAt
              ? []
              : [
                  {
                    label: "Last delivery",
                    value: value(s, (l) => ago(l.lastDeliveryAt)),
                    note: "As of the last report.",
                  },
                ]),
          ],
    },
    api: {
      text: "",
      rows: [
        ...gone,
        {
          label: "Running for",
          value: value(api, (a) => formatSpan(a.uptimeSeconds)),
          note: "It restarts with every deploy.",
        },
        {
          label: "Delay",
          value: value(delivery, (d) => (d.lagSeconds == null ? "—" : d.lagSeconds < 1 ? "under a second" : formatSpan(d.lagSeconds))),
          note: "From the honeypot to the database, in batches sent every few seconds. The median of the 200 newest events.",
        },
      ],
    },
    database: {
      text: "",
      rows: [
        {
          label: "Status",
          value: value(database, (d) => (d.up ? "answering" : "not answering")),
          note: database?.up === false
            ? "Events wait on the Raspberry Pi until it is back."
            : `${database?.sizeBytes == null ? "Events" : `${formatBytes(database.sizeBytes)} of events`} and what has been worked out from them.`,
          fault: database?.up === false,
        },
        {
          label: "Last event",
          value: value(delivery, (d) => (has("clock-skewed") && skew ? `${formatSpan(skew)} ahead` : ago(d.lastEventAt))),
          note: has("clock-skewed")
            ? "The clock on the Raspberry Pi and the clock on the server disagree."
            : has("events-stale")
              ? `Too long ago. Attacks come in around the clock, and ${limit} without one is a fault.`
              : `Attacks come in around the clock. ${limit} without one counts as a fault.`,
          fault: has("events-stale") || has("clock-skewed"),
        },
        {
          label: "Free disk space",
          value: value(database, (d) => percent(d.diskFreePercent)),
          note: database?.diskLow
            ? "Low. The database stops if the disk fills up."
            : "The database stops if this runs out. That has happened, so a warning now comes well before.",
          fault: Boolean(database?.diskLow),
        },
      ],
    },
    site: {
      text: "",
      rows:
        status && !api?.commit
          ? []
          : [
              {
                label: "Version",
                value: value(api, (a) => a.commit),
                href: api?.commit && `${GITHUB}/commit/${api.commit}`,
                note: api?.deployedAt
                  ? `Deployed ${formatDate(api.deployedAt)} at ${formatClock(api.deployedAt)}. The link shows what changed.`
                  : "The link shows what changed.",
              },
            ],
    },
  };
}
