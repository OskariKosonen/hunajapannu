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

// No comma and no quote: this runs over finished JSON, where those two are
// structure and [84,249] would be a list of figures.
const SEPARATOR = String.raw`(?:[._\-:/ ]|\[\.\]|\(\.\)|%2[Ee]|\\\\\.)`;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patternsFor(address) {
  if (net.isIPv6(address)) return [`(?<![0-9a-f:])${escape(address)}(?![0-9a-f:])`];
  const octets = address.split('.');
  const hex = octets.map((o) => Number(o).toString(16).padStart(2, '0'));
  // Neighbouring digits would make it a different address. Letters may touch
  // it, as in "host84.249.…".
  const joined = (parts) => `(?<!\\d)${parts.join(SEPARATOR)}(?!\\d)`;
  return [
    joined(octets),
    joined([...octets].reverse()),
    `(?<![0-9a-f])${hex.join('')}(?![0-9a-f])`,
    `(?<![0-9a-f])${hex.slice(0, 3).join('')}-${octets[3]}(?!\\d)`,
  ];
}

/**
 * @param {string[]} addresses  Canonical IPv4 or IPv6 addresses.
 * @returns {(text: string) => string}
 */
function createMask(addresses) {
  if (addresses.length === 0) return (text) => text;
  const pattern = new RegExp(addresses.flatMap(patternsFor).join('|'), 'gi');
  return (text) => text.replace(pattern, (found) => (
    // Separators are kept, percent-encoding included.
    found.replace(/%2e|[0-9a-f]+/gi, (part) => (/^%2e$/i.test(part) ? part : 'x'))
  ));
}

module.exports = { createMask };
