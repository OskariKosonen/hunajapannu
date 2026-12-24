const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  addDays,
  buildHistory,
  countDaySql,
  firstDayOf,
  planDays,
  staleDays,
  MAX_HISTORY_DAYS,
} = require('../lib/daily');

const NOW = Date.parse('2026-12-24T10:00:00Z');
const row = (day, events, extra = {}) => ({
  day, events, logins: 0, commands: 0, connections: events, unique_ips: 1, sessions: 1, ...extra,
});

describe('staleDays', () => {
  test('names each old day once, oldest first', () => {
    // Sorted because two batches marking the same days must lock them in the
    // same order.
    const ts = ['2026-11-13T09:00:00.000Z', '2026-10-30T23:59:59.999Z', '2026-11-13T21:00:00.000Z'];
    assert.deepEqual(staleDays(ts, NOW), ['2026-10-30', '2026-11-13']);
  });

  test('live traffic marks nothing', () => {
    assert.deepEqual(staleDays(['2026-12-24T09:59:00.000Z', '2026-12-24T00:00:00.000Z'], NOW), []);
  });

  test('the last seconds of yesterday are a late delivery', () => {
    assert.deepEqual(staleDays(['2026-12-23T23:59:59.999Z'], NOW), ['2026-12-23']);
  });

  test('days are UTC whatever offset the timestamp carries', () => {
    assert.deepEqual(staleDays(['2026-12-01T00:30:00+02:00'], NOW), ['2026-11-30']);
  });

  test('a missing or malformed timestamp is skipped, not thrown on', () => {
    // This runs inside the ingest transaction. An exception here would roll
    // the batch back, and the forwarder would retry it forever.
    assert.deepEqual(staleDays([undefined, null, '', 'nonsense', {}], NOW), []);
  });

  test('a clock running ahead does not mark a day that has not happened', () => {
    assert.deepEqual(staleDays(['2027-01-01T00:00:00.000Z'], NOW), []);
  });
});

describe('planDays', () => {
  const hoursAgo = (h) => NOW - h * 3600 * 1000;
  /** Every finished day from firstDay counted `h` hours ago. */
  const allCounted = (firstDay, h = 1) => {
    const m = new Map();
    for (let d = firstDay; d < '2026-12-24'; d = addDays(d, 1)) m.set(d, hoursAgo(h));
    return m;
  };
  const plan = (o) => planDays({ nowMs: NOW, firstDay: '2026-12-01', counted: allCounted('2026-12-01'), stale: [], limit: 8, ...o });

  test('with nothing to repair, only today is counted', () => {
    assert.deepEqual(plan({}), ['2026-12-24']);
  });

  test('a day touched by a replay is counted again, however old', () => {
    assert.deepEqual(plan({ stale: ['2026-12-02'] }), ['2026-12-24', '2026-12-02']);
  });

  test('recent days are recounted once their count is six hours old', () => {
    assert.deepEqual(plan({ counted: allCounted('2026-12-01', 7) }),
      ['2026-12-24', '2026-12-23', '2026-12-22', '2026-12-21']);
  });

  test('a count taken before the day ended is not a count', () => {
    // The API stopped at noon on the 5th and came back on the 24th. Its row
    // for the 5th exists and holds half a day.
    const counted = allCounted('2026-12-01');
    counted.set('2026-12-05', Date.parse('2026-12-05T12:00:00Z'));
    assert.deepEqual(plan({ counted }), ['2026-12-24', '2026-12-05']);
  });

  test('just after midnight, yesterday is finished off at once', () => {
    const nowMs = Date.parse('2026-12-24T00:04:00Z');
    const counted = allCounted('2026-12-01', 10.5);
    counted.set('2026-12-23', Date.parse('2026-12-23T23:55:00Z'));
    assert.ok(planDays({ nowMs, firstDay: '2026-12-01', counted, stale: [], limit: 8 }).includes('2026-12-23'));
  });

  test('an empty table is filled a few days per run, newest first', () => {
    const days = plan({ firstDay: '2025-11-24', counted: new Map() });
    assert.equal(days.length, 8, 'bounded');
    assert.equal(days[0], '2026-12-24');
    assert.equal(days[7], '2026-12-17');
  });

  test('repeated runs reach the first day and then stop', () => {
    const counted = new Map();
    let runs = 0;
    for (; runs < 200; runs++) {
      const days = plan({ firstDay: '2025-11-24', counted });
      if (days.length === 1) break;
      for (const d of days) counted.set(d, NOW);
    }
    // 395 finished days, seven a run beside today.
    assert.equal(runs, 57);
    assert.equal(counted.size, 396);
  });

  test('a replay of many days does not exceed the limit either', () => {
    const stale = Array.from({ length: 20 }, (_, i) => addDays('2026-12-01', i));
    assert.equal(plan({ stale }).length, 8);
  });

  test('marks outside the series are ignored', () => {
    assert.deepEqual(plan({ stale: ['1999-01-01', '2026-12-24', '2027-01-01'] }), ['2026-12-24']);
  });
});

describe('buildHistory', () => {
  const at = { firstDay: '2026-12-18', nowMs: NOW };
  const rows = [
    row('2026-12-18', 100),
    row('2026-12-19', 0),
    row('2026-12-20', 0),
    // 21 is not counted yet
    row('2026-12-22', 300, { commands: 0, connections: 300 }),
    row('2026-12-23', 200),
    row('2026-12-24', 50),
  ];

  test('every day is present, in order', () => {
    const h = buildHistory(rows, at);
    assert.equal(h.days.length, 7);
    assert.equal(h.days[0].day, '2026-12-18');
    assert.equal(h.days[6].day, '2026-12-24');
  });

  test('no data, a real zero and not counted yet are three different things', () => {
    const { days } = buildHistory(rows, at);
    assert.deepEqual([days[1].state, days[1].events], ['empty', null]);
    assert.deepEqual([days[3].state, days[3].events], ['pending', null]);
    assert.deepEqual([days[4].state, days[4].commands], ['counted', 0]);
  });

  test('today is in the series but not in the median or the day count', () => {
    const { summary } = buildHistory(rows, at);
    assert.equal(summary.days, 6);
    assert.equal(summary.daysWithData, 3);
    assert.equal(summary.daysPending, 1);
    assert.equal(summary.medianDay, 200, 'of 100, 200 and 300; today, 50, would drag it down');
    assert.deepEqual(summary.busiestDay, { day: '2026-12-22', events: 300 });
    assert.equal(summary.events, 650);
  });

  test('the longest gap counts empty days, not uncounted ones', () => {
    // Reporting a backfill that has not finished as a three-day outage would
    // invent an incident.
    assert.deepEqual(buildHistory(rows, at).summary.longestGap, { from: '2026-12-19', to: '2026-12-20', days: 2 });
  });

  test('a day with no gap reports none', () => {
    assert.equal(buildHistory([row('2026-12-23', 5)], { firstDay: '2026-12-23', nowMs: NOW }).summary.longestGap, null);
  });

  test('before today has an event, today is not an outage', () => {
    const h = buildHistory([row('2026-12-23', 5), row('2026-12-24', 0)], { firstDay: '2026-12-23', nowMs: NOW });
    assert.equal(h.summary.longestGap, null);
  });

  test('with nothing counted yet the summary holds nulls and not NaN', () => {
    const { summary } = buildHistory([], at);
    assert.equal(summary.medianDay, null);
    assert.equal(summary.busiestDay, null);
    assert.equal(summary.daysPending, 6);
  });
});

test('one nonsense timestamp cannot stretch the series past five years', () => {
  const first = firstDayOf(Date.parse('1970-01-01T00:00:00Z'), NOW);
  const { days } = buildHistory([], { firstDay: first, nowMs: NOW });
  assert.equal(days.length, MAX_HISTORY_DAYS);
  assert.equal(firstDayOf(Date.parse('2025-11-24T11:17:57Z'), NOW), '2025-11-24');
});

test('the counting statement keeps the timestamp column bare, so its index applies', () => {
  const sql = countDaySql('$1::date');
  assert.match(sql, /WHERE "timestamp" >= /);
  assert.doesNotMatch(sql, /date_trunc|"timestamp"::date/);
});
