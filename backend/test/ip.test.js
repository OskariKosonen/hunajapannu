const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { parseIp } = require('../lib/ip');

describe('parseIp', () => {
  test('accepts one IPv4 address as it is', () => {
    assert.equal(parseIp('203.0.113.7'), '203.0.113.7');
  });

  test('gives every spelling of an IPv6 address one form', () => {
    // The result is a cache key: two spellings must not cost two queries.
    for (const s of ['2001:DB8:0:0:0:0:0:1', '2001:db8::1', '2001:0db8::0001']) {
      assert.equal(parseIp(s), '2001:db8::1');
    }
  });

  test('unwraps an IPv4-mapped address to the IPv4 it stands for', () => {
    assert.equal(parseIp('::ffff:1.2.3.4'), '1.2.3.4');
    assert.equal(parseIp('::FFFF:c0a8:0105'), '192.168.1.5');
    assert.equal(parseIp('::ffff:0:0'), '0.0.0.0');
  });

  test('refuses what inet would accept but is not one address', () => {
    // '1.2.3.4/16'::inet is valid SQL, and a range.
    for (const s of ['1.2.3.4/16', '10/8', '2001:db8::/32', 'fe80::1%eth0']) {
      assert.equal(parseIp(s), null, s);
    }
  });

  test('refuses everything else', () => {
    for (const s of ['', '1.2.3', '1.2.3.256', '01.2.3.4', '1.2.3.4 ', "1.2.3.4'--", 'featured', '1.2.3.4:22',
      '1'.repeat(5000), undefined, null, 16909060, ['1.2.3.4']]) {
      assert.equal(parseIp(s), null, String(s).slice(0, 20));
    }
  });
});
