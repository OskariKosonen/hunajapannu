const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { assessStatus, buildSeries, cleanHeartbeat, describeSensor } = require('../lib/heartbeat');
const { parseRevision } = require('../lib/revision');

const NOW = Date.parse('2026-12-24T10:00:00Z');

describe('cleanHeartbeat', () => {
  test('keeps a healthy reading as it is', () => {
    const beat = cleanHeartbeat({
      uptime_seconds: 86400.4, cpu_temp_c: 51.2, load1: 0.31, cpu_count: 4,
      mem_used_percent: 38.5, disk_used_percent: 61, backlog_bytes: 512,
      deadletter_batches: 0, last_delivery_at: '2026-12-24T09:59:30Z',
    }, NOW);
    assert.deepEqual(beat, {
      uptime_seconds: 86400, cpu_temp_c: 51.2, load1: 0.31, cpu_count: 4,
      mem_used_percent: 38.5, disk_used_percent: 61, backlog_bytes: 512,
      deadletter_batches: 0, last_delivery_at: '2026-12-24T09:59:30.000Z',
    });
  });

  test('a heartbeat with every probe failed is still a heartbeat', () => {
    const beat = cleanHeartbeat({}, NOW);
    assert.ok(Object.values(beat).every((v) => v === null));
  });

  test('anything that is not an object is refused', () => {
    for (const body of [null, undefined, 'up', 7, []]) assert.equal(cleanHeartbeat(body, NOW), null);
  });

  test('percentages and counts are clamped to what the columns can mean', () => {
    const beat = cleanHeartbeat({ mem_used_percent: 104, disk_used_percent: -3, backlog_bytes: -1, load1: -1, uptime_seconds: 1e300 }, NOW);
    assert.equal(beat.mem_used_percent, 100);
    assert.equal(beat.disk_used_percent, 0);
    assert.equal(beat.backlog_bytes, 0);
    assert.equal(beat.load1, 0);
    assert.ok(Number.isSafeInteger(beat.uptime_seconds));
  });

  test('an impossible temperature is dropped, because clamping would invent one', () => {
    assert.equal(cleanHeartbeat({ cpu_temp_c: 51200 }, NOW).cpu_temp_c, null);
    assert.equal(cleanHeartbeat({ cpu_count: 0 }, NOW).cpu_count, null);
  });

  test('strings, NaN and nested values become gaps', () => {
    const beat = cleanHeartbeat({ load1: '0.3', cpu_temp_c: NaN, uptime_seconds: { $gt: 0 }, last_delivery_at: 5 }, NOW);
    assert.ok(Object.values(beat).every((v) => v === null));
  });

  test('a fast clock on the Pi cannot report a delivery in the future', () => {
    assert.equal(cleanHeartbeat({ last_delivery_at: '2026-12-24T11:00:00Z' }, NOW).last_delivery_at, '2026-12-24T10:00:00.000Z');
    assert.equal(cleanHeartbeat({ last_delivery_at: '1970-01-01T00:00:00Z' }, NOW).last_delivery_at, null);
  });

  test('unknown fields are ignored', () => {
    assert.ok(!('hostname' in cleanHeartbeat({ hostname: 'x' }, NOW)));
  });
});

describe('describeSensor', () => {
  const beat = (minutesAgo) => ({ received_at: new Date(NOW - minutesAgo * 60_000), cpu_temp_c: 51.234, backlog_bytes: '512' });

  test('never having reported is its own state', () => {
    assert.deepEqual(describeSensor(undefined, NOW), { state: 'never', latest: null });
  });

  test('two missed heartbeats are not late, three are', () => {
    assert.equal(describeSensor(beat(14), NOW).state, 'fresh');
    assert.equal(describeSensor(beat(17), NOW).state, 'late');
  });

  test('bigint columns arrive as strings and leave as numbers', () => {
    const { latest } = describeSensor(beat(1), NOW);
    assert.equal(latest.backlogBytes, 512);
    assert.equal(latest.cpuTempC, 51.2);
    assert.equal(latest.uptimeSeconds, null, 'a missing probe stays missing, not 0');
  });
});

test('the series keeps a slot for every half hour, reported or not', () => {
  const s = buildSeries([{ bucket: 0, beats: '6', cpu_temp_c: 50, load1: 0.2, mem_used_percent: 40 }, { bucket: 47, beats: 5, cpu_temp_c: 45 }], NOW);
  assert.equal(s.length, 48);
  assert.equal(s[47].cpuTempC, 50, 'newest last');
  assert.equal(s[0].cpuTempC, 45);
  assert.deepEqual([s[20].heartbeats, s[20].cpuTempC], [0, null]);
});

describe('assessStatus', () => {
  const ok = { databaseUp: true, ingest: { ingestStale: false, clockSkewed: false }, disk: { diskLow: false }, sensorState: 'fresh' };

  test('everything fine', () => {
    assert.deepEqual(assessStatus(ok), { state: 'ok', problems: [] });
  });

  test('no heartbeat yet is not a fault', () => {
    // The API deploys before the forwarder that sends the first one.
    assert.equal(assessStatus({ ...ok, sensorState: 'never' }).state, 'ok');
  });

  test('a down database is the whole answer', () => {
    // With no database every other check reads as failed too, and listing them
    // would describe one fault as four.
    assert.deepEqual(assessStatus({ ...ok, databaseUp: false, ingest: { ingestStale: true, clockSkewed: false } }),
      { state: 'down', problems: ['database-down'] });
  });

  test('separate faults are reported separately', () => {
    assert.deepEqual(
      assessStatus({ ...ok, ingest: { ingestStale: true, clockSkewed: false }, disk: { diskLow: true }, sensorState: 'late' }),
      { state: 'degraded', problems: ['events-stale', 'heartbeat-late', 'disk-low'] }
    );
  });
});

describe('parseRevision', () => {
  test('a short sha and the time HEAD last moved', () => {
    assert.deepEqual(parseRevision('f7c8fc2a00000000000000000000000000000000', 'HEAD@{1798069933}'),
      { commit: 'f7c8fc2', deployedAt: '2026-12-23T23:52:13.000Z' });
  });

  test('no git, no answer, no error text passed on', () => {
    assert.deepEqual(parseRevision('', ''), { commit: null, deployedAt: null });
    assert.deepEqual(parseRevision('fatal: not a git repository', 'HEAD@{0}'), { commit: null, deployedAt: null });
  });
});
