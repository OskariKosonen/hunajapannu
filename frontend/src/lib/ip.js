/**
 * Reading an IP address out of whatever someone pasted.
 *
 * The person looking one up has it from their own logs, so it arrives the way
 * logs write it: with a port, in brackets, defanged, or IPv4 dressed as IPv6.
 * The API is strict; the forgiving happens here.
 */

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?!$)|$)){4}$/;

/** IPv6 in its canonical short form, or null. The browser's URL parser knows the grammar. */
function canonicalV6(text) {
  if (!/^[0-9a-f:.]+$/i.test(text) || !text.includes(":")) return null;
  try {
    return new URL(`http://[${text}]/`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}

/**
 * "1.2.3[.]4", "1.2.3.4:51234", "[2001:DB8::1]:22" or "::ffff:1.2.3.4" -> the
 * address; anything else -> null.
 */
export function parseIp(raw) {
  let text = String(raw ?? "")
    .trim()
    .replace(/\[\.\]|\(\.\)/g, ".");
  const bracketed = text.match(/^\[([^\]]+)\](?::\d{1,5})?$/);
  if (bracketed) text = bracketed[1];
  else text = text.replace(/^(\d+\.\d+\.\d+\.\d+):\d{1,5}$/, "$1");

  if (IPV4.test(text)) return text;
  const v6 = canonicalV6(text);
  const mapped = v6?.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!mapped) return v6;
  const [hi, lo] = mapped.slice(1).map((h) => parseInt(h, 16));
  return [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
}

/**
 * Addresses that only mean something inside one network: private ranges,
 * loopback, link-local and carrier-grade NAT. "Never seen here" would be a
 * misleading answer for one of these.
 */
export const isPrivateIp = (ip) =>
  /^(?:0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) ||
  /^(?:::1?$|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/i.test(ip);
