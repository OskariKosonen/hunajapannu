/**
 * Everything the honeypot knows about one address.
 *
 * GET /api/public/cowrie/ips/:ip
 *
 * The other endpoints read tables that are already aggregated. There is no
 * per-address rollup, so this reads cowrie_events itself, which makes the
 * bounds the interesting part: the busiest address has 87,000 events and
 * takes 2.7 s to add up, and anyone can ask for it.
 *
 *   - One address, exactly, validated before it reaches SQL (lib/ip.js).
 *   - At most SCAN_LIMIT events are read, newest first. The response says when
 *     that cut something off.
 *   - A statement timeout well under the pool's own.
 *   - A few lookups at a time, so a script walking the address space cannot
 *     take every pool connection from the dashboard.
 *   - A cache of its own, so the same script cannot evict everyone else's.
 */

const { pool } = require('../db');
const { createCache } = require('../cache');
const { lookupGeo } = require('../geo');
const { parseIp } = require('../lib/ip');
const { recordClassSql } = require('../lib/record-class');
const { shapeActivity, clientIdentity } = require('../lib/ip-profile');

const SCAN_LIMIT = 20000;
// How much of a command is matched and shown. A dropper names its download
// server early; what follows this far in is payload.
const COMMAND_HEAD = 4000;
const STATEMENT_TIMEOUT_MS = 5000;
const MAX_CONCURRENT = 4;

const PROFILE_TTL = 5 * 60 * 1000;
// Someone who checks an address, gets nothing and tries again after it shows
// up in the live feed should not be told "never seen" for long.
const NOT_FOUND_TTL = 60 * 1000;

const NOT_FOUND = Object.freeze({ notFound: true });

const profiles = createCache({ max: 300, ttl: PROFILE_TTL });
// A few hundred distinct fingerprints exist, and thousands of addresses share
// the common ones, so this is counted once per fingerprint, not per address.
const sharedFingerprints = createCache({ max: 200, ttl: 10 * 60 * 1000 });

/**
 * The newest SCAN_LIMIT events from one address, then every figure over them.
 *
 * "ORDER BY timestamp DESC LIMIT n" is the obvious way to write the scan and
 * the wrong one. With no index on (src_ip, timestamp), PostgreSQL either
 * fetches every row for the address and sorts, so the cap saves nothing, or
 * walks the timestamp index backwards and throws away everyone else's rows
 * until it has enough, which for a quiet address can be most of the table.
 *
 * The index on src_ip stores equal keys in row-position order, and rows are
 * only ever appended, so reading it backwards yields the newest rows first
 * and stops at the limit. ORDER BY src_ip is what asks for that direction,
 * and the BETWEEN keeps it: under "src_ip = $1" the planner knows the sort is
 * a no-op and drops it. The planner settings in loadActivity() rule out the
 * plans that would read everything first.
 *
 * Newest therefore means last recorded: a gap replayed from the Pi's logs
 * sorts by when it was replayed.
 */
const PROFILE_SQL = `
  WITH raw AS MATERIALIZED (
    -- Each command is read once, here: its opening for matching and display, a
    -- hash for telling two apart, and its length. Long values are stored
    -- compressed, out of line, and every expression that touches one unpacks it
    -- again. One address sent 260 commands of 100 kB, and comparing those in
    -- place took this query 40 seconds. The || '' below unpacks it, once.
    SELECT ts, session_id, username, password, country_iso, asn, org, city,
           left(cmd, ${COMMAND_HEAD})         AS command,
           octet_length(cmd)                  AS command_length,
           sha256(convert_to(cmd, 'UTF8'))    AS command_hash
      FROM (SELECT "timestamp" AS ts, session_id, username, password,
                   NULLIF(command, '') || '' AS cmd, country_iso, asn, org, city
              FROM cowrie_events
             WHERE src_ip BETWEEN $1::inet AND $1::inet
             ORDER BY src_ip DESC
             LIMIT $2) s
  ),
  ev AS MATERIALIZED (
    SELECT raw.*,
           CASE WHEN command IS NOT NULL THEN ${recordClassSql('command', 'command_hash')} END AS class,
           (COALESCE(username, '') <> '' OR COALESCE(password, '') <> '') AS login
      FROM raw
  ),
  -- The other end of the same index: the first row recorded for the address,
  -- which is older than anything in a capped scan.
  oldest AS (
    SELECT "timestamp" AS ts FROM cowrie_events
     WHERE src_ip BETWEEN $1::inet AND $1::inet
     ORDER BY src_ip ASC
     LIMIT 1
  )
  SELECT
    (SELECT to_jsonb(t) FROM (
       SELECT count(*)                                                    AS events,
              LEAST(min(ts), (SELECT ts FROM oldest))                     AS first_seen,
              min(ts)                                                     AS "from",
              max(ts)                                                     AS last_seen,
              count(DISTINCT (ts AT TIME ZONE 'UTC')::date)               AS active_days,
              count(DISTINCT session_id)                                  AS sessions,
              count(DISTINCT session_id) FILTER (WHERE class = 'command') AS sessions_with_commands,
              count(*) FILTER (WHERE login)                               AS logins,
              count(DISTINCT password) FILTER (WHERE login)               AS passwords,
              count(DISTINCT username) FILTER (WHERE login)               AS usernames,
              count(DISTINCT (username, password)) FILTER (WHERE login)   AS pairs,
              count(*) FILTER (WHERE class = 'command')                   AS commands,
              count(DISTINCT command_hash) FILTER (WHERE class = 'command') AS distinct_commands
         FROM ev) t)                                                      AS totals,
    (SELECT to_jsonb(g) FROM (
       SELECT country_iso, asn, org, city FROM ev
        ORDER BY (country_iso IS NULL), ts DESC LIMIT 1) g)               AS geo,
    (SELECT jsonb_agg(c) FROM (
       SELECT left(username, 200) AS username, left(password, 200) AS password, count(*) AS total
         FROM ev WHERE login
        GROUP BY ev.username, ev.password
        ORDER BY total DESC, min(ts) LIMIT 8) c)                     AS creds,
    (SELECT jsonb_agg(c) FROM (
       SELECT min(command) AS command, min(command_length) AS length, count(*) AS total
         FROM ev WHERE class = 'command'
        GROUP BY command_hash
        -- Ties in the order they were run: most addresses run a script once,
        -- and that order is what makes the list readable as one.
        ORDER BY total DESC, min(ts) LIMIT 8) c)                     AS commands,
    (SELECT jsonb_agg(f.command) FROM (
       SELECT min(command) AS command
         FROM ev
        WHERE class = 'command' AND command ~* '(https?|ftp)://|(wget|curl|tftp|fetch)\\s'
        GROUP BY command_hash
        ORDER BY count(*) DESC LIMIT 50) f)                               AS fetches,
    -- Captured files are stored without the session they came from, so they
    -- cannot be tied to an address, except where one of Cowrie's own log
    -- lines names the file's hash. Those stopped being recorded in July 2026.
    (SELECT jsonb_agg(f) FROM (
       SELECT h.sha256, a.vt_malicious, a.vt_type
         FROM (SELECT DISTINCT substring(command FROM '[0-9a-f]{64}') AS sha256
                 FROM ev
                WHERE class = 'log_artifact'
                  AND command ~ '^(Downloaded URL|SFTP Uploaded file|Saved (redir|stdin) contents)') h
         JOIN cowrie_files_agg a ON a.sha256 = h.sha256
        ORDER BY a.vt_malicious DESC NULLS LAST, h.sha256 LIMIT 8) f)     AS files,
    (SELECT jsonb_agg(b.v) FROM (
       SELECT substring(command FROM 'Remote SSH version: (.*)') AS v
         FROM ev
        WHERE class = 'log_artifact' AND command LIKE 'Remote SSH version: %'
        GROUP BY ev.command ORDER BY count(*) DESC LIMIT 1) b)            AS banners,
    (SELECT jsonb_agg(b.v) FROM (
       SELECT substring(command FROM '[0-9a-f]{32}') AS v
         FROM ev
        WHERE class = 'log_artifact' AND command LIKE 'SSH client hassh fingerprint: %'
        GROUP BY ev.command ORDER BY count(*) DESC LIMIT 1) b)            AS hasshes,
    (SELECT jsonb_agg(f) FROM (
       SELECT fp.client_version, fp.hassh, count(*) AS sessions
         FROM (SELECT DISTINCT session_id FROM ev WHERE session_id IS NOT NULL) s
         JOIN cowrie_client_fingerprints fp ON fp.session_id = s.session_id
        GROUP BY fp.client_version, fp.hassh
        ORDER BY sessions DESC LIMIT 5) f)                                AS fingerprints,
    (SELECT jsonb_agg(s) FROM (
       SELECT session_id, min(ts) AS started_at, max(ts) AS ended_at,
              count(*) FILTER (WHERE login)             AS logins,
              count(*) FILTER (WHERE class = 'command') AS commands
         FROM ev WHERE session_id IS NOT NULL
        GROUP BY session_id
        ORDER BY started_at DESC LIMIT 10) s)                             AS sessions`;

/** The scan, on one connection, with its plan and its time limit fixed. */
async function loadActivity(ip) {
  const client = await pool.connect();
  let broken;
  try {
    // All local to this transaction. jit is off because plans are ruled out by
    // giving them an absurd cost, and a high cost is also what makes
    // PostgreSQL spend a few hundred milliseconds compiling a query.
    await client.query(
      `BEGIN READ ONLY;
       SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS};
       SET LOCAL enable_sort = off;
       SET LOCAL enable_bitmapscan = off;
       SET LOCAL jit = off`
    );
    const { rows } = await client.query(PROFILE_SQL, [ip, SCAN_LIMIT]);
    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    // A connection that cannot even roll back is not fit to go back in the pool.
    await client.query('ROLLBACK').catch((e) => {
      broken = e;
    });
    throw err;
  } finally {
    client.release(broken);
  }
}

/** How many addresses have used this client build; null when that fails. */
async function addressesSharing(hassh) {
  try {
    const { ips } = await sharedFingerprints.cached(hassh, async () => {
      const { rows } = await pool.query(
        'SELECT count(DISTINCT src_ip) AS ips FROM cowrie_client_fingerprints WHERE hassh = $1',
        [hassh]
      );
      return { ips: Number(rows[0].ips) };
    });
    return ips;
  } catch (err) {
    // The profile is still worth sending without it.
    console.error('Fingerprint count failed:', err.message);
    return null;
  }
}

async function loadProfile(ip) {
  const row = await loadActivity(ip);
  const activity = shapeActivity(row, { scanLimit: SCAN_LIMIT });

  const [peers, hosting] = await Promise.all([
    pool.query(
      `SELECT list_count, first_seen, last_seen, country_iso, asn, org, city,
              (SELECT count(*) FROM cowrie_peer_lists) AS lists
         FROM cowrie_botnet_peers
        WHERE peer_ip = $1::inet`,
      [ip]
    ),
    // Download servers rarely attack in person, so an address out of a
    // firewall log may be known here only from this side.
    pool.query(
      `SELECT count(*) AS urls, min(first_seen) AS first_seen, max(last_seen) AS last_seen
         FROM cowrie_iocs
        WHERE ioc_type = 'url' AND substring(value FROM '^[a-z]+://([^/:?#]+)') = $1`,
      [ip]
    ),
  ]);
  const peer = peers.rows[0];
  const hosted = Number(hosting.rows[0].urls);
  if (activity.events === 0 && !peer && hosted === 0) return NOT_FOUND;

  const client = clientIdentity(row.fingerprints, row.banners, row.hasshes);
  const [sharing, tunnels] = await Promise.all([
    client.hassh ? addressesSharing(client.hassh) : null,
    activity.events > 0
      ? pool.query(
          `SELECT dst_host, dst_port, count(*) AS requests, sum(count(*)) OVER () AS total
             FROM cowrie_tunnel_requests
            WHERE src_ip = $1::inet AND timestamp >= $2::timestamptz - interval '1 minute'
            GROUP BY dst_host, dst_port
            ORDER BY requests DESC, dst_host
            LIMIT 5`,
          [ip, activity.window.from]
        )
      : { rows: [] },
  ]);

  const geo = [row.geo, peer, lookupGeo(ip)].find((g) => g?.country_iso || g?.asn) || {};
  return {
    ip,
    country_iso: geo.country_iso ?? null,
    city: geo.city ?? null,
    asn: geo.asn == null ? null : Number(geo.asn),
    org: geo.org ?? null,
    ...activity,
    client: {
      ...client,
      // Other addresses: this one is in the count when its own fingerprint
      // came from the table being counted, not from an old log line.
      shared_with:
        sharing == null ? null : Math.max(sharing - (row.fingerprints?.some((f) => f.hassh) ? 1 : 0), 0),
    },
    tunnels: {
      requests: Number(tunnels.rows[0]?.total || 0),
      destinations: tunnels.rows.map((r) => ({
        dst_host: r.dst_host.slice(0, 200),
        dst_port: r.dst_port,
        requests: Number(r.requests),
      })),
    },
    peer: peer
      ? {
          list_count: Number(peer.list_count),
          lists: Number(peer.lists),
          first_seen: peer.first_seen,
          last_seen: peer.last_seen,
        }
      : null,
    payload_host: hosted
      ? { urls: hosted, first_seen: hosting.rows[0].first_seen, last_seen: hosting.rows[0].last_seen }
      : null,
  };
}

let running = 0;

/** loadProfile(), a few at a time. Past that it says so instead of queueing. */
async function loadWithinLimit(ip) {
  if (running >= MAX_CONCURRENT) throw Object.assign(new Error('Too many lookups'), { code: 'BUSY' });
  running += 1;
  try {
    return await loadProfile(ip);
  } finally {
    running -= 1;
  }
}

module.exports = function registerIpRoutes(app) {
  app.get('/api/public/cowrie/ips/:ip', async (req, res) => {
    const ip = parseIp(req.params.ip);
    if (!ip) return res.status(400).json({ error: 'Not an IPv4 or IPv6 address' });

    try {
      const profile = await profiles.cached(ip, () => loadWithinLimit(ip), {
        ttl: (data) => (data === NOT_FOUND ? NOT_FOUND_TTL : PROFILE_TTL),
      });
      if (profile === NOT_FOUND) return res.status(404).json({ error: 'Address never seen here' });
      res.json(profile);
    } catch (err) {
      // 57014 is PostgreSQL's code for a query cancelled by its timeout.
      if (err.code === 'BUSY' || err.code === '57014') {
        return res.status(503).set('Retry-After', '5').json({ error: 'Busy, try again in a moment' });
      }
      console.error('Error in /api/public/cowrie/ips/:ip:', err);
      res.status(500).json({ error: 'Database query failed' });
    }
  });
};
