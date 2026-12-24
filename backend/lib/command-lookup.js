/**
 * "How often do bots run this?", for one command.
 *
 * The caller sends a SHA-256 of the command, not the command. The table is
 * keyed on that hash anyway, and it means the text a visitor typed never
 * reaches this server, its logs or the access log of the proxy in front of it.
 *
 * An exact match is the honest answer but often zero: nobody else typed that
 * address. So the caller may also name the program, and gets how many captured
 * attempts used it, in any command.
 */

const { verbsOf } = require('./featured');

const SHA256 = /^[0-9a-f]{64}$/;
const PROGRAM = /^[a-z0-9][a-z0-9._+-]{0,31}$/;

// Past this a command is payload, and scanning it finds nothing. Totals are
// therefore a floor, and the site words them as one.
const SCAN_CHARS = 4000;

/**
 * Validates the query string. Every field is a fixed shape, so nothing free
 * form gets as far as a cache key or a query.
 *
 * @returns {{ sha256: string, template: string|null, program: string|null } | { error: string }}
 */
function parseLookup(query) {
  const field = (name) => (typeof query[name] === 'string' ? query[name].toLowerCase() : query[name]);
  const sha256 = field('sha256');
  const template = field('template') ?? null;
  const program = field('program') ?? null;
  if (typeof sha256 !== 'string' || !SHA256.test(sha256)) {
    return { error: 'sha256 must be 64 hexadecimal characters' };
  }
  if (template !== null && (typeof template !== 'string' || !SHA256.test(template))) {
    return { error: 'template must be 64 hexadecimal characters' };
  }
  if (program !== null && (typeof program !== 'string' || !PROGRAM.test(program))) {
    return { error: 'program must be a program name' };
  }
  return { sha256, template, program };
}

/**
 * The programs a command runs, each once.
 *
 * verbsOf() reads the first word of each piece, which is right for choosing a
 * session but counts `uptime=$(cat /proc/uptime)` as running uptime. Here
 * assignments are dropped, $( ) and brackets open a new piece, and quoted text
 * is not read as commands.
 */
function programsIn(command) {
  const text = command
    .slice(0, SCAN_CHARS)
    .replace(/(?<!-c )'[^']*'/g, "''")
    .replace(/(?<!-c )"[^"$`]*"/g, '""')
    .replace(/\$\(|`|[({]/g, ';')
    .replace(/(^|[\s;&|])[A-Za-z_]\w*=[^\s;&|]*/g, '$1');
  return new Set(verbsOf(text));
}

/**
 * Attempts per program over the captured commands.
 *
 * @param {Array<{ command: string, total: number|string }>} rows
 * @returns {Map<string, number>}
 */
function programTotals(rows) {
  const totals = new Map();
  for (const { command, total } of rows) {
    if (!command) continue;
    for (const program of programsIn(command)) {
      totals.set(program, (totals.get(program) ?? 0) + Number(total || 0));
    }
  }
  return totals;
}

module.exports = { parseLookup, programsIn, programTotals };
