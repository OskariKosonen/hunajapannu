/**
 * What the sensor says about itself: cleaning a heartbeat on the way in, and
 * turning the last day of them into a verdict and a short series on the way
 * out.
 *
 * The sender is our own forwarder behind a bearer token, so this is not about
 * hostile input. It is about a probe that reads garbage on some future kernel:
 * the bad reading becomes a gap, and the rest of the heartbeat is kept.
 */

// The forwarder sends one every five minutes. Three in a row have to go
// missing before it is worth saying anything; one lost POST over a home
// connection is not news.
const HEARTBEAT_EVERY_SECONDS = 300;
const HEARTBEAT_LATE_AFTER_SECONDS = 3 * HEARTBEAT_EVERY_SECONDS + 60;

const HOUR_MS = 60 * 60 * 1000;

/** A finite number, or null. Strings are refused, not coerced: '' is not 0. */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const clamp = (v, min, max) => (num(v) == null ? null : Math.min(Math.max(v, min), max));
const whole = (v, max) => (num(v) == null ? null : Math.round(clamp(v, 0, max)));

/** Outside the range a reading is wrong, and clamping it would invent one. */
const within = (v, min, max) => (num(v) != null && v >= min && v <= max ? v : null);

function deliveryTime(v, nowMs) {
  if (typeof v !== 'string' || v.length > 40) return null;
  const ms = Date.parse(v);
  if (Number.isNaN(ms) || ms < nowMs - 366 * 24 * HOUR_MS) return null;
  // A Pi clock running fast must not report a delivery that has not happened.
  return new Date(Math.min(ms, nowMs)).toISOString();
}

/**
 * @param {unknown} body  the parsed JSON of POST /api/cowrie/heartbeat
 * @returns {object|null} column values, or null when the body is not an object
 */
function cleanHeartbeat(body, nowMs) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return null;
  return {
    uptime_seconds: whole(body.uptime_seconds, 100 * 366 * 24 * 3600),
    cpu_temp_c: within(body.cpu_temp_c, -40, 125),
    load1: clamp(body.load1, 0, 10_000),
    cpu_count: within(body.cpu_count, 1, 1024) && Math.round(body.cpu_count),
    mem_used_percent: clamp(body.mem_used_percent, 0, 100),
    disk_used_percent: clamp(body.disk_used_percent, 0, 100),
    backlog_bytes: whole(body.backlog_bytes, Number.MAX_SAFE_INTEGER),
    deadletter_batches: whole(body.deadletter_batches, 1_000_000_000),
    last_delivery_at: deliveryTime(body.last_delivery_at, nowMs),
  };
}

const round1 = (v) => (v == null ? null : Math.round(Number(v) * 10) / 10);
const int = (v) => (v == null ? null : Number(v));

/** The newest heartbeat as the API reports it. state: never | fresh | late. */
function describeSensor(row, nowMs) {
  if (!row) return { state: 'never', latest: null };
  const at = new Date(row.received_at).getTime();
  const ageSeconds = Math.max(0, Math.round((nowMs - at) / 1000));
  return {
    state: ageSeconds > HEARTBEAT_LATE_AFTER_SECONDS ? 'late' : 'fresh',
    latest: {
      at: new Date(at).toISOString(),
      ageSeconds,
      uptimeSeconds: int(row.uptime_seconds),
      cpuTempC: round1(row.cpu_temp_c),
      load1: row.load1 == null ? null : Math.round(Number(row.load1) * 100) / 100,
      cpuCount: int(row.cpu_count),
      memUsedPercent: round1(row.mem_used_percent),
      diskUsedPercent: round1(row.disk_used_percent),
      backlogBytes: int(row.backlog_bytes),
      deadletterBatches: int(row.deadletter_batches),
      lastDeliveryAt: row.last_delivery_at ? new Date(row.last_delivery_at).toISOString() : null,
    },
  };
}

const SERIES_BUCKETS = 48; // half an hour each

/**
 * The last 24 hours in half-hour averages, oldest first.
 *
 * Always 48 entries. A half hour with no heartbeat is there with nulls, so a
 * chart drawn from this shows the hole; dropping it would join the two sides
 * with a straight line and hide the one thing worth seeing.
 *
 * @param {Array<object>} rows  { bucket, beats, cpu_temp_c, load1,
 *   mem_used_percent }, bucket counting half hours back from now, 0 the newest
 */
function buildSeries(rows, nowMs) {
  const byBucket = new Map(rows.map((r) => [Number(r.bucket), r]));
  const step = (24 * HOUR_MS) / SERIES_BUCKETS;
  return Array.from({ length: SERIES_BUCKETS }, (_, i) => {
    const bucket = SERIES_BUCKETS - 1 - i;
    const r = byBucket.get(bucket);
    return {
      at: new Date(nowMs - (bucket + 1) * step).toISOString(),
      heartbeats: Number(r?.beats ?? 0),
      cpuTempC: round1(r?.cpu_temp_c),
      load1: r?.load1 == null ? null : Math.round(Number(r.load1) * 100) / 100,
      memUsedPercent: round1(r?.mem_used_percent),
    };
  });
}

/**
 * One verdict for the whole pipeline, as codes the page turns into sentences.
 *
 * Arriving events are the strongest evidence there is, so they decide. A late
 * heartbeat while events keep coming means the heartbeat is broken and not the
 * sensor, and a sensor that has never sent one (the API deploys before the
 * forwarder does) is not a fault at all.
 */
function assessStatus({ databaseUp, ingest, disk, sensorState }) {
  if (!databaseUp) return { state: 'down', problems: ['database-down'] };
  const problems = [];
  if (ingest.ingestStale) problems.push('events-stale');
  if (ingest.clockSkewed) problems.push('clock-skewed');
  if (sensorState === 'late') problems.push('heartbeat-late');
  if (disk.diskLow) problems.push('disk-low');
  return { state: problems.length === 0 ? 'ok' : 'degraded', problems };
}

module.exports = {
  assessStatus,
  buildSeries,
  cleanHeartbeat,
  describeSensor,
  HEARTBEAT_EVERY_SECONDS,
  SERIES_BUCKETS,
};
