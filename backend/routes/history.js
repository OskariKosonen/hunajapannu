/**
 * GET /api/public/cowrie/history
 *
 * One entry per UTC day since the first event, and what they add up to. Reads
 * cowrie_daily, about 400 rows, and never cowrie_events beyond its two ends;
 * keeping the table current is backend/daily.js, which also drops this cache
 * entry whenever it has written something.
 *
 * Every day in the range is present. Its `state` says why the figures are
 * null when they are: see buildHistory in lib/daily.js.
 */

const { pool } = require('../db');
const { cached } = require('../cache');
const { HISTORY_CACHE_KEY } = require('../daily');
const { buildHistory, firstDayOf } = require('../lib/daily');

const TTL = 5 * 60 * 1000;

module.exports = function registerHistoryRoutes(app) {
  async function computeHistory() {
    const nowMs = Date.now();
    const [first, daily] = await Promise.all([
      pool.query('SELECT MIN(timestamp) AS first_event FROM cowrie_events'),
      pool.query(
        `SELECT day::text AS day, events, logins, commands, connections, unique_ips, sessions
           FROM cowrie_daily`
      ),
    ]);
    const firstEvent = first.rows[0]?.first_event;
    if (!firstEvent) return { timezone: 'UTC', from: null, to: null, summary: null, days: [] };
    return buildHistory(daily.rows, {
      firstDay: firstDayOf(new Date(firstEvent).getTime(), nowMs),
      nowMs,
    });
  }

  app.get('/api/public/cowrie/history', async (_req, res) => {
    try {
      res.json(await cached(HISTORY_CACHE_KEY, computeHistory, { ttl: TTL }));
    } catch (err) {
      console.error('Error in /api/public/cowrie/history:', err);
      res.status(500).json({ error: 'Database query failed' });
    }
  });
};
