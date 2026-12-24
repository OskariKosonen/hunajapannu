/**
 * Keeps the sensor's own address out of everything the public API says.
 *
 * Some bots stamp the address of their target into the commands they run, and
 * the target here is a home connection. The addresses to mask are the ones the
 * forwarder has delivered from; see migration 020 for why they are learned and
 * not configured.
 *
 * Applied to finished responses, not in each query. Commands come out of a
 * dozen endpoints, as JSON, CSV and plain text, and the next endpoint somebody
 * adds has to be covered without anybody remembering to.
 */

const { pool } = require('./db');
const { leaderboardCache } = require('./cache');
const { createMask, maskPattern } = require('./lib/address-mask');
const { parseIp } = require('./lib/ip');

const known = new Set();
let mask = createMask([]);

// Loopback, private, link-local and carrier NAT: a test or a replay run on the
// server itself. They identify nobody, and masking them would blank out half
// of what bots type.
const NOT_PUBLIC = /^(?:0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe[89ab])/;

function add(addresses) {
  const before = known.size;
  for (const address of addresses) known.add(address);
  if (known.size > before) mask = createMask([...known]);
  return known.size > before;
}

/** Before the server listens, so no answer goes out unmasked after a restart. */
async function loadSensorAddresses() {
  const { rows } = await pool.query('SELECT host(address) AS address FROM sensor_addresses');
  add(rows.map((r) => parseIp(r.address)).filter(Boolean));
}

/**
 * Called for every authenticated delivery. Does nothing at all for an address
 * already known, which is every call but the first.
 */
function noteSensorAddress(rawIp) {
  const address = parseIp(rawIp);
  if (!address || NOT_PUBLIC.test(address) || !add([address])) return;
  // Cached answers hold text that was built before this address was known, and
  // the command search looks through that text.
  leaderboardCache.clear();
  // Masking already works from memory. A failure here only means learning the
  // address again after the next restart.
  pool.query('INSERT INTO sensor_addresses (address) VALUES ($1) ON CONFLICT DO NOTHING', [address])
    .catch((err) => console.error('Could not store the sensor address:', err.message));
}

/**
 * For a query whose answer would confirm a guess: a search, or a lookup by
 * hash. Masking what comes back is not enough there, because that something
 * came back is the answer. Such a query leaves these rows out altogether:
 *
 *   `AND NOT COALESCE(password ~* $2, false)` with sensorPattern() as $2
 *
 * Null when no address is known, which makes that condition true.
 */
const sensorPattern = () => maskPattern([...known]);

const maskSensorAddress = (text) => (typeof text === 'string' ? mask(text) : text);

/** Express middleware. res.json() ends in res.send(), so this sees both. */
function maskResponses(_req, res, next) {
  const send = res.send.bind(res);
  res.send = (body) => send(maskSensorAddress(body));
  next();
}

module.exports = { loadSensorAddresses, noteSensorAddress, maskSensorAddress, maskResponses, sensorPattern };
