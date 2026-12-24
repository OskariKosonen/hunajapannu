/**
 * Turns the status endpoint's codes and seconds into sentences.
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
 * @param {boolean} [announced] the shell already says so at the top of the page
 */
export function headline(status, failed, now, announced = false) {
  if (!status) {
    if (failed && announced) return { ok: false, title: "There is nothing to check until it is back.", detail: "" };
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
