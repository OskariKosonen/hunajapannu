/**
 * The arithmetic behind the History view: which days need counting, which old
 * days a batch of events touched, and what the finished series says.
 *
 * No database here. The SQL that counts one day is kept as text because two
 * things run it, the refresh job (backend/daily.js) and the backfill script
 * (db/backfill/017_daily.sh reads it out of this file), and a second copy in
 * the script would drift: the chart would change shape at the date the
 * backfill was run, and nothing would error.
 *
 * Days are 'YYYY-MM-DD' strings in UTC throughout. A Date would invite a
 * timezone back in, and the strings sort and compare correctly as they are.
 */

const { recordClassSql } = require('./record-class');

const DAY_MS = 86_400_000;

// Five years. One event with a nonsense timestamp must not turn the series
// into two thousand years of empty days.
const MAX_HISTORY_DAYS = 1826;

// Days before today that get recounted on a schedule even when nothing marked
// them, for rows that reach the table without passing through ingest.
const RECENT_DAYS = 3;
const RECENT_EVERY_MS = 6 * 60 * 60 * 1000;

const toDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (day) => Date.parse(`${day}T00:00:00Z`);
const addDays = (day, n) => toDay(dayMs(day) + n * DAY_MS);

/**
 * Counts one day and stores the result. `day` is a SQL expression of type date
 * ('$1::date' from the API, a literal from the script), never user input.
 *
 * The range is on the bare timestamp column so idx_events_timestamp applies;
 * date_trunc() on the column would read the whole table.
 *
 * Commands go through the record classes. Until 25 July 2026 the forwarder
 * stored Cowrie's own log messages in the command column ("New connection:",
 * "Remote SSH version:"), one for nearly every event, and counting the column
 * made every one of those days all commands.
 */
const countDaySql = (day) => `
INSERT INTO cowrie_daily (day, events, logins, commands, connections, unique_ips, sessions, counted_at)
SELECT ${day},
       count(*),
       count(*) FILTER (WHERE login),
       count(*) FILTER (WHERE typed AND NOT login),
       count(*) FILTER (WHERE NOT typed AND NOT login),
       count(DISTINCT src_ip),
       count(DISTINCT session_id),
       now()
  FROM (SELECT src_ip, session_id,
               COALESCE(username <> '' OR password <> '', false) AS login,
               -- '' is one of the artifacts, so a missing command is none.
               ${recordClassSql("COALESCE(command, '')", "sha256(convert_to(COALESCE(command, ''), 'UTF8'))")} = 'command' AS typed
          FROM cowrie_events
         WHERE "timestamp" >= (${day})::timestamp AT TIME ZONE 'UTC'
           AND "timestamp" <  (${day} + 1)::timestamp AT TIME ZONE 'UTC') e
ON CONFLICT (day) DO UPDATE SET
  events      = EXCLUDED.events,
  logins      = EXCLUDED.logins,
  commands    = EXCLUDED.commands,
  connections = EXCLUDED.connections,
  unique_ips  = EXCLUDED.unique_ips,
  sessions    = EXCLUDED.sessions,
  counted_at  = EXCLUDED.counted_at`;

/**
 * The finished days a batch of events belongs to, oldest first.
 *
 * Today is left out because it is recounted every few minutes anyway, and
 * marking it would add a write to every batch of live traffic. Sorted, so two
 * batches marking the same days take their row locks in the same order.
 */
function staleDays(timestamps, nowMs) {
  const today = toDay(nowMs);
  const days = new Set();
  for (const ts of timestamps) {
    const ms = Date.parse(ts);
    if (Number.isNaN(ms)) continue;
    const day = toDay(ms);
    // Outside four-digit years toISOString() changes shape, and such a day is
    // outside the series in any case.
    if (/^\d{4}-/.test(day) && day < today) days.add(day);
  }
  return [...days].sort();
}

/** The first day of the series: the oldest event, within reason. */
function firstDayOf(firstEventMs, nowMs) {
  const floor = addDays(toDay(nowMs), -(MAX_HISTORY_DAYS - 1));
  const first = toDay(firstEventMs);
  return first > floor ? first : floor;
}

/**
 * Which days to count now, most useful first, at most `limit` of them.
 *
 * Today, then days a late delivery touched, then recent days whose count is
 * getting old, then days nobody has counted, newest first. Whatever does not
 * fit is still missing or still marked next time, so a restart, a missed week
 * or a backfill that never ran all heal the same way, a few days per run.
 *
 * A count taken before its day was over does not count as one. Otherwise an
 * API that stopped at noon and came back a week later would leave half a day
 * on the chart for good.
 *
 * @param {object} o
 * @param {string} o.firstDay
 * @param {Map<string, number>} o.counted  day -> ms when it was last counted
 * @param {string[]} o.stale               days marked by ingest
 */
function planDays({ nowMs, firstDay, counted, stale, limit }) {
  const today = toDay(nowMs);
  const isFinal = (day) => (counted.get(day) ?? 0) >= dayMs(day) + DAY_MS;
  const plan = new Set([today]);

  for (const day of [...stale].sort().reverse()) {
    if (day >= firstDay && day < today) plan.add(day);
  }
  for (let i = 1; i <= RECENT_DAYS; i++) {
    const day = addDays(today, -i);
    if (day < firstDay) break;
    if (!isFinal(day) || nowMs - counted.get(day) >= RECENT_EVERY_MS) plan.add(day);
  }
  for (let day = addDays(today, -1); day >= firstDay && plan.size < limit; day = addDays(day, -1)) {
    if (!isFinal(day)) plan.add(day);
  }
  return [...plan].slice(0, limit);
}

const median = (sorted) => {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/** The longest run of consecutive empty days, or null when there is none. */
function longestEmptyRun(days) {
  let longest = null;
  let run = null;
  for (const d of days) {
    if (d.state !== 'empty') {
      run = null;
      continue;
    }
    run = run ? { from: run.from, to: d.day, days: run.days + 1 } : { from: d.day, to: d.day, days: 1 };
    if (!longest || run.days > longest.days) longest = run;
  }
  return longest;
}

/**
 * Every day from the first to today, with no holes, plus what they add up to.
 *
 * state is what keeps "no data" apart from "zero":
 *   counted  events are stored for this day; a 0 in any column is a real zero
 *   empty    counted, and nothing is stored: the pipeline was down. The
 *            figures are null, because "0 attacks" would be a claim about the
 *            internet, and all we know is that the honeypot recorded none
 *   pending  not counted yet
 *
 * @param {Array<object>} rows  cowrie_daily rows, day as 'YYYY-MM-DD'
 */
function buildHistory(rows, { firstDay, nowMs }) {
  const today = toDay(nowMs);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days = [];
  for (let day = firstDay; day <= today; day = addDays(day, 1)) {
    const r = byDay.get(day);
    const state = !r ? 'pending' : Number(r.events) > 0 ? 'counted' : 'empty';
    const figure = (v) => (state === 'counted' ? Number(v) : null);
    days.push({
      day,
      state,
      events: figure(r?.events),
      logins: figure(r?.logins),
      commands: figure(r?.commands),
      connections: figure(r?.connections),
      uniqueIps: figure(r?.unique_ips),
      sessions: figure(r?.sessions),
    });
  }

  // Today is still filling up, so it can neither be a typical day nor, before
  // its first event, an outage.
  const finished = days.filter((d) => d.day < today);
  const withData = finished.filter((d) => d.state === 'counted');

  let busiest = null;
  for (const d of days) {
    if (d.state === 'counted' && (!busiest || d.events > busiest.events)) busiest = d;
  }

  return {
    timezone: 'UTC',
    from: firstDay,
    to: today,
    summary: {
      // Finished days only: the denominator for daysWithData and medianDay.
      days: finished.length,
      daysWithData: withData.length,
      daysPending: finished.filter((d) => d.state === 'pending').length,
      events: days.reduce((sum, d) => sum + (d.events ?? 0), 0),
      medianDay: median(withData.map((d) => d.events).sort((a, b) => a - b)),
      busiestDay: busiest && { day: busiest.day, events: busiest.events },
      longestGap: longestEmptyRun(finished),
    },
    days,
  };
}

module.exports = {
  addDays,
  buildHistory,
  countDaySql,
  firstDayOf,
  planDays,
  staleDays,
  toDay,
  MAX_HISTORY_DAYS,
};
