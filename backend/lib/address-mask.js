/**
 * Finds an address in text however a bot spelled it, and masks it.
 *
 * Seen in captured commands: the four numbers joined by underscores. The other
 * spellings here are the ones the same tools use for hosts elsewhere: dots,
 * dashes, defanged or percent-encoded dots, the octets reversed as in DNS, and
 * hexadecimal, which is also how some providers name a customer's line.
 *
 * The octets become x and everything around them stays, so a reader can still
 * see that the bot wrote an address there.
 */

const net = require('node:net');

// No comma, quote or colon: this runs over finished JSON, where [203,0] is a
// list of figures and 12:13:50.123 is a time of day.
const SEPARATOR = String.raw`(?:[._\-/ ]|\[\.\]|\(\.\)|%2[Ee]|\\\\\.){1,3}`;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patternsFor(address) {
  if (net.isIPv6(address)) return [`(?<![0-9a-f:])${escape(address)}(?![0-9a-f:])`];
  const octets = address.split('.');
  const hex = octets.map((o) => Number(o).toString(16).padStart(2, '0'));
  // A digit or two more on either end could make it a different address. More
  // than an octet has room for cannot, and bots do try passwords made of the
  // address and "1234". Letters may touch
  // it, as in "host203.0.…", and so may a control character, which JSON writes
  // with digits: \\u0001.
  const before = (first) => (first.length === 3 ? '' : `(?:(?<![0-9])|(?<=[0-9]{${4 - first.length}})|(?<=\\\\u[0-9a-f]{4}))`);
  const after = (last) => (last.length === 3 ? '' : `(?![0-9]{1,${3 - last.length}}(?![0-9]))`);
  const joined = (parts) => `${before(parts[0])}0*${parts.join(`${SEPARATOR}0*`)}${after(parts.at(-1))}`;
  // Its first three numbers on their own give away the street. Followed by a
  // fourth they are a neighbour's address, which is somebody else.
  const network = `${before(octets[0])}0*${octets.slice(0, 3).join(`${SEPARATOR}0*`)}(?!(?:${SEPARATOR})?[0-9])`;
  // Digits alone could be any figure, so those need a sign that they are not:
  // 0x in front of the hexadecimal form, a URL around the decimal one.
  const hexStart = /^\d+$/.test(hex.join('')) ? '(?<=0x)' : '(?<![0-9a-f])';
  const decimal = octets.reduce((n, o) => n * 256 + Number(o), 0);
  return [
    joined(octets),
    joined([...octets].reverse()),
    network,
    `${hexStart}${hex.join('')}(?![0-9a-f])`,
    `(?<![0-9a-f])${hex.slice(0, 3).join('')}-${octets[3]}(?!\\d)`,
    `(?<=[/@])${decimal}(?!\\d)`,
  ];
}

/**
 * The pattern itself, or null without an address. Written so that PostgreSQL
 * reads it the same way (~*), for queries that must leave such rows out.
 */
const maskPattern = (addresses) => (addresses.length === 0 ? null : addresses.flatMap(patternsFor).join('|'));

/**
 * @param {string[]} addresses  Canonical IPv4 or IPv6 addresses.
 * @returns {(text: string) => string}
 */
function createMask(addresses) {
  if (addresses.length === 0) return (text) => text;
  const pattern = new RegExp(maskPattern(addresses), 'gi');
  return (text) => text.replace(pattern, (found) => (
    // Separators are kept, percent-encoding included.
    found.replace(/%2e|[0-9a-f]+/gi, (part) => (/^%2e$/i.test(part) ? part : 'x'))
  ));
}

module.exports = { createMask, maskPattern };
