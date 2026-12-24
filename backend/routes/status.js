/**
 * GET /api/public/cowrie/status
 *
 * /health answers the watchdog: is anything wrong right now. This answers a
 * visitor: how is this thing running, from the Raspberry Pi to the database.
 * Same verdicts (lib/health, lib/disk), more context.
 *
 * Public, so it says how the parts are doing and never what or where they
 * are: no hostnames, addresses, paths or software versions. The commit is the
 * exception that costs nothing, since the repository is public.
 *
 * It answers 200 even when the database is down, because that is when somebody
 * would look at it.
 */

const fs = require('node:fs/promises');

const { pool } = require('../db');
const { cached } = require('../cache');
const { assessIngest } = require('../lib/health');
const { assessDisk } = require('../lib/disk');
const { assessStatus, buildSeries, describeSensor, SERIES_BUCKETS } = require('../lib/heartbeat');
const { readRevision } = require('../lib/revision');
const {
  INGEST_STALE_AFTER_SECONDS,
  CLOCK_SKEW_TOLERANCE_SECONDS,
  DISK_PATH,
  DISK_LOW_FREE_MB,
} = require('../config');

// Short, because "is it up" loses its point when the answer is old. For the same
// reason it opts out of serving an expired answer while a new one is computed.
const TTL = 20 * 1000;

/** Rows, or null when this one query failed. The rest of the page stands. */
async function rowsOrNull(sql, params) {
  try {
    return (await pool.query(sql, params)).rows;
  } catch (err) {
    console.error('Status query failed:', err.message);
    return null;
  }
}

module.exports = function registerStatusRoutes(app) {
  const revision = readRevision();

  async function computeStatus() {
    const newest = await rowsOrNull('SELECT MAX(timestamp) AS last_event FROM cowrie_events');
    const databaseUp = newest !== null;

    // Skipped when the first query failed: each would wait out its own
    // connection timeout to learn the same thing.
    const [lag, latest, series, reporting, size] = databaseUp
      ? await Promise.all([
          // How long an event takes from the Pi's log to a stored row. The
          // median of the newest 200, so one replayed batch does not set it.
          rowsOrNull(
            `SELECT percentile_cont(0.5) WITHIN GROUP (
                      ORDER BY GREATEST(EXTRACT(EPOCH FROM created_at - "timestamp"), 0)) AS seconds
               FROM (SELECT created_at, "timestamp" FROM cowrie_events
                      WHERE created_at IS NOT NULL
                      ORDER BY "timestamp" DESC LIMIT 200) t`
          ),
          rowsOrNull('SELECT * FROM sensor_heartbeats ORDER BY received_at DESC LIMIT 1'),
          rowsOrNull(
            `SELECT LEAST(floor(EXTRACT(EPOCH FROM now() - received_at) / $1), $2 - 1)::int AS bucket,
                    COUNT(*) AS beats, AVG(cpu_temp_c) AS cpu_temp_c, AVG(load1) AS load1,
                    AVG(mem_used_percent) AS mem_used_percent
               FROM sensor_heartbeats
              WHERE received_at > now() - interval '24 hours'
              GROUP BY 1`,
            [(24 * 3600) / SERIES_BUCKETS, SERIES_BUCKETS]
          ),
          rowsOrNull('SELECT MIN(received_at) AS since FROM sensor_heartbeats'),
          rowsOrNull('SELECT pg_database_size(current_database()) AS bytes'),
        ])
      : [null, null, null, null, null];

    const now = Date.now();
    const lastEvent = newest?.[0]?.last_event ? new Date(newest[0].last_event) : null;
    const ingest = assessIngest(lastEvent, now, {
      staleAfterSeconds: INGEST_STALE_AFTER_SECONDS,
      skewToleranceSeconds: CLOCK_SKEW_TOLERANCE_SECONDS,
    });
    const disk = assessDisk(await fs.statfs(DISK_PATH).catch(() => null), { lowFreeMb: DISK_LOW_FREE_MB });
    const sensor = describeSensor(latest?.[0], now);
    const points = buildSeries(series ?? [], now);
    const { commit, deployedAt } = await revision;
    const lagSeconds = lag?.[0]?.seconds;

    return {
      ...assessStatus({ databaseUp, ingest, disk, sensorState: sensor.state }),
      checkedAt: new Date(now).toISOString(),
      sensor: {
        // Nothing is known about the sensor when the table cannot be read,
        // which is not the same as it never having reported.
        state: latest === null ? 'unknown' : sensor.state,
        latest: sensor.latest,
        reportingSince: reporting?.[0]?.since ? new Date(reporting[0].since).toISOString() : null,
        heartbeats24h: series === null ? null : points.reduce((n, p) => n + p.heartbeats, 0),
        series: points,
      },
      delivery: {
        lastEventAt: ingest.lastEventAt,
        lastEventAgeSeconds: databaseUp ? ingest.lastEventAgeSeconds : null,
        stale: databaseUp ? ingest.ingestStale : null,
        staleAfterSeconds: INGEST_STALE_AFTER_SECONDS,
        lagSeconds: lagSeconds == null ? null : Math.round(Number(lagSeconds)),
      },
      api: {
        uptimeSeconds: Math.round(process.uptime()),
        commit,
        deployedAt,
      },
      database: {
        up: databaseUp,
        sizeBytes: size?.[0]?.bytes == null ? null : Number(size[0].bytes),
        diskFreePercent: disk.diskUsedPercent == null ? null : 100 - disk.diskUsedPercent,
        diskLow: disk.diskLow,
      },
    };
  }

  app.get('/api/public/cowrie/status', async (_req, res) => {
    try {
      res.json(await cached('status', computeStatus, { ttl: TTL, stale: 0 }));
    } catch (err) {
      console.error('Error in /api/public/cowrie/status:', err);
      res.status(500).json({ error: 'Status check failed' });
    }
  });
};
