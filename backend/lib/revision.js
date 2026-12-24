/**
 * Which commit this process is running, and when it was put there.
 *
 * Read once at startup and never again: the deploy resets the working tree a
 * minute before it restarts the API, so asking git later would name a revision
 * that is on disk but not running.
 *
 * The time comes from the reflog. The deploy moves HEAD with `git reset
 * --hard`, and a rollback does too, so the last entry is when the current code
 * was put in place; the commit's own date is only when it was written.
 *
 * Everything here is optional. No git, no reflog or a tarball install gives
 * nulls, and the page leaves the line out.
 */

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const run = promisify(execFile);
const git = async (...args) => {
  try {
    const { stdout } = await run('git', args, { cwd: __dirname, timeout: 5000 });
    return stdout.trim();
  } catch {
    return '';
  }
};

/** Pure, for the tests. Anything but the expected shapes becomes null. */
function parseRevision(sha, reflogEntry) {
  const seconds = /@\{(\d{9,11})\}$/.exec(reflogEntry)?.[1];
  return {
    commit: /^[0-9a-f]{7,40}$/.test(sha) ? sha.slice(0, 7) : null,
    deployedAt: seconds ? new Date(Number(seconds) * 1000).toISOString() : null,
  };
}

async function readRevision() {
  const [sha, entry] = await Promise.all([
    git('rev-parse', 'HEAD'),
    git('log', '--walk-reflogs', '-1', '--date=unix', '--format=%gd', 'HEAD'),
  ]);
  return parseRevision(sha, entry);
}

module.exports = { parseRevision, readRevision };
