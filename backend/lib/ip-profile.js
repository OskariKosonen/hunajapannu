/**
 * Pure helpers behind /ips/:ip, kept out of the route so they can be tested
 * without a database.
 */

const { extractUrls, hostOf, isRealHost } = require('./urls');
const { tagCommand } = require('./mitre');

const num = (v) => Number(v || 0);
const iso = (v) => (v ? new Date(v).toISOString() : null);

// Attackers send multi-kilobyte passwords and hundred-kilobyte scripts. The
// profile shows a list, so each value is cut, and a command says how long it
// really was.
const MAX_CRED_CHARS = 120;
const MAX_COMMAND_CHARS = 1000;
const MAX_URL_CHARS = 300;
const MAX_URLS = 8;

const cut = (value, max) => (value == null ? null : value.slice(0, max));

/** Distinct payload URLs named in a set of commands, in the order given. */
function payloadUrls(commands, limit = MAX_URLS) {
  const urls = new Set();
  for (const command of commands || []) {
    for (const url of extractUrls(command)) if (isRealHost(hostOf(url))) urls.add(url);
  }
  return { total: urls.size, rows: [...urls].slice(0, limit).map((u) => cut(u, MAX_URL_CHARS)) };
}

/**
 * The client identity to show, from two sources.
 *
 * cowrie_client_fingerprints has it per session since August 2026. Before
 * that, Cowrie's own log lines carried the same two facts in the command
 * field, so an address that stopped coming before then still has an answer.
 */
function clientIdentity(fingerprints, banners, hasshes) {
  const best = (key) => fingerprints?.find((f) => f[key])?.[key];
  return {
    client_version: cut(best('client_version') ?? banners?.[0] ?? null, 200),
    hassh: best('hassh') ?? hasshes?.[0] ?? null,
  };
}

/** The scan's one row -> the endpoint's activity fields. */
function shapeActivity(row, { scanLimit }) {
  const t = row.totals || {};
  const events = num(t.events);
  return {
    events,
    first_seen: iso(t.first_seen),
    last_seen: iso(t.last_seen),
    active_days: num(t.active_days),
    sessions: num(t.sessions),
    sessions_with_commands: num(t.sessions_with_commands),
    logins: num(t.logins),
    passwords: num(t.passwords),
    usernames: num(t.usernames),
    credential_pairs: num(t.pairs),
    commands: num(t.commands),
    distinct_commands: num(t.distinct_commands),
    // Every count covers this window. When `capped` is true the address has
    // more history than was read, and the counts are floors, not totals.
    window: {
      capped: events >= scanLimit,
      limit: scanLimit,
      from: iso(t.from),
      to: iso(t.last_seen),
    },
    top_credentials: (row.creds || []).map((c) => ({
      username: cut(c.username, MAX_CRED_CHARS),
      password: cut(c.password, MAX_CRED_CHARS),
      total: num(c.total),
    })),
    top_commands: (row.commands || []).map((c) => ({
      command: cut(c.command, MAX_COMMAND_CHARS),
      length: num(c.length),
      total: num(c.total),
      tags: tagCommand(c.command),
    })),
    download_urls: payloadUrls(row.fetches),
    files: (row.files || []).map((f) => ({
      sha256: f.sha256,
      vt_malicious: f.vt_malicious ?? null,
      vt_type: f.vt_type ?? null,
    })),
    recent_sessions: (row.sessions || []).map((s) => ({
      session_id: s.session_id,
      started_at: iso(s.started_at),
      ended_at: iso(s.ended_at),
      logins: num(s.logins),
      commands: num(s.commands),
    })),
  };
}

module.exports = { shapeActivity, payloadUrls, clientIdentity };
