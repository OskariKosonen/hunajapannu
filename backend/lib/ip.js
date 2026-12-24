/**
 * Address validation for the one endpoint that takes an address.
 *
 * PostgreSQL's inet parser is more generous than this needs to be: it accepts
 * "10/8" and "1.2.3.4/16", so handing it raw input would turn a lookup into a
 * range scan. Anything that is not exactly one address stops here.
 */

const net = require('node:net');

/**
 * One IPv4 or IPv6 address in canonical form, or null.
 *
 * Canonical because the result is a cache key: "2001:DB8:0::1" and
 * "2001:db8::1" are one address and should cost one query. IPv4-mapped
 * addresses (::ffff:1.2.3.4, how a dual-stack listener logs an IPv4 client)
 * become the IPv4 address they stand for, which is how they are stored here.
 */
function parseIp(raw) {
  if (typeof raw !== 'string' || raw.length > 45) return null;
  const family = net.isIP(raw);
  if (family === 4) return raw;
  // isIP() accepts a zone ("fe80::1%eth0"), which inet rejects with an error.
  if (family !== 6 || raw.includes('%')) return null;
  // The URL parser compresses and lowercases an IPv6 host.
  const canonical = new URL(`http://[${raw}]/`).hostname.slice(1, -1);
  const mapped = canonical.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!mapped) return canonical;
  const [hi, lo] = mapped.slice(1).map((h) => parseInt(h, 16));
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
}

module.exports = { parseIp };
