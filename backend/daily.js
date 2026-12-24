/**
 * Keeps cowrie_daily up to date from inside the API.
 *
 * A cron job would be one more thing to install on the server and one more
 * thing nobody notices has stopped. The API is already running and already
 * supervised.
 *
 * It must never get in the way of what the API is for, so: one day at a time,
 * on one connection of the twenty, a fixed number of days per run, and the
 * next run is scheduled only when this one has finished, which is what stops a
 * slow run from overlapping the next.
 *
 * Nothing is remembered between runs. Each one works out what is missing from
 * the table itself (planDays in lib/daily.js), so there is no state for a
 * restart to lose.
 */

const { pool } = require('./db');
const { leaderboardCache } = require('./cache');
const { countDaySql, firstDayOf, planDays, toDay } = require('./lib/daily');

const HISTORY_CACHE_KEY = 'history';

const EVERY_MS = Number(process.env.DAILY_REFRESH_MS || 10 * 60 * 1000);
// Lets a deploy's health check and the first visitors have the database first.
const FIRST_AFTER_MS = Number(process.env.DAILY_REFRESH_DELAY_MS || 15 * 1000);
const MAX_DAYS_PER_RUN = 8;
// The pool's 15 s is sized for a visitor waiting on the answer. The busiest
// days hold ~170k rows, and reading one that is not in memory takes a while.
const DAY_TIMEOUT_MS = 60 * 1000;

const COUNT_DAY = countDaySql('$1::date');

async function countDay(day) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL statement_timeout = ${DAY_TIMEOUT_MS}`);
    await client.query(COUNT_DAY, [day]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** One run. Resolves to the days it counted. */
async function refreshDaily(nowMs = Date.now(), isStopped = () => false) {
  const first = await pool.query('SELECT MIN(timestamp) AS first_event FROM cowrie_events');
  if (!first.rows[0]?.first_event) return [];

  const counted = await pool.query('SELECT day::text AS day, counted_at FROM cowrie_daily');
  // marked_at as text: a JavaScript Date keeps milliseconds and PostgreSQL
  // keeps microseconds, and the delete below has to compare the exact value.
  const stale = await pool.query('SELECT day::text AS day, marked_at::text AS marked_at FROM cowrie_daily_stale');
  const marks = new Map(stale.rows.map((r) => [r.day, r.marked_at]));

  const plan = planDays({
    nowMs,
    firstDay: firstDayOf(new Date(first.rows[0].first_event).getTime(), nowMs),
    counted: new Map(counted.rows.map((r) => [r.day, new Date(r.counted_at).getTime()])),
    stale: [...marks.keys()],
    limit: MAX_DAYS_PER_RUN,
  });

  const done = [];
  for (const day of plan) {
    if (isStopped()) break;
    try {
      await countDay(day);
      // Only the mark that was there before the count started. A batch that
      // landed during it has moved marked_at on, and its events may not be in
      // the number just written, so that mark has to survive to the next run.
      if (marks.has(day)) {
        await pool.query(
          'DELETE FROM cowrie_daily_stale WHERE day = $1::date AND marked_at <= $2::timestamptz',
          [day, marks.get(day)]
        );
      }
      done.push(day);
    } catch (err) {
      // One day that will not count must not hold up the others.
      console.error(`Daily count failed for ${day}:`, err.message);
    }
  }
  if (done.length > 0) leaderboardCache.delete(HISTORY_CACHE_KEY);
  return done;
}

/** Starts the loop. Returns a function that stops it. */
function startDailyRefresh() {
  let stopped = false;
  let timer = null;

  const schedule = (ms) => {
    if (stopped) return;
    timer = setTimeout(run, ms);
    // Never the reason the process stays alive.
    timer.unref();
  };
  const run = async () => {
    try {
      const done = await refreshDaily(Date.now(), () => stopped);
      const past = done.filter((day) => day !== toDay(Date.now()));
      if (past.length > 0) console.log(`Daily counts refreshed: ${past.join(', ')}`);
    } catch (err) {
      console.error('Daily refresh failed:', err.message);
    }
    schedule(EVERY_MS);
  };

  schedule(FIRST_AFTER_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

module.exports = { refreshDaily, startDailyRefresh, HISTORY_CACHE_KEY };
