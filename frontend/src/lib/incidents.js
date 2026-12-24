/**
 * Production incidents that the daily chart can show, oldest first.
 *
 * Every date and figure is from the commit that fixed the thing (8a4cbdc and
 * e76bcc9, ab0b967 and 5edc99f, 484ede7, 8128102). Days are UTC, like the
 * chart.
 *
 * Whether an outage left a hole is not written here, because it depends on
 * what was replayed afterwards and that can still change. The page reads it
 * off the data (coverage() in lib/history.js) and adds `ifMissing` or
 * `ifComplete` to match, so the text can never contradict the chart above it.
 */
export const INCIDENTS = [
  {
    id: "cloudflare-403",
    from: "2026-08-11",
    to: "2026-08-15",
    title: "Deliveries refused for four days",
    text: "Cloudflare began answering 403 to the forwarder's default User-Agent. Every service looked healthy, so nobody noticed. The age of the newest event has been monitored since.",
    ifMissing:
      "Cowrie had rotated its log several times by the time deliveries resumed, and the forwarder did not follow rotated files yet. It does now.",
    ifComplete:
      "The forwarder did not follow rotated logs yet, so three days were skipped. It does now, and they were restored in December from the logs on the Raspberry Pi.",
  },
  {
    id: "long-command",
    from: "2026-09-06",
    to: "2026-09-06",
    title: "Twelve hours stuck on one long command",
    text: "An attacker sent a 4,792-byte command, too long for a database index. The insert failed and the forwarder retried the same batch every minute.",
    ifComplete: "The events waited in the log on the Raspberry Pi and were delivered after the fix.",
  },
  {
    id: "migration-disk-full",
    from: "2026-09-22",
    to: "2026-09-22",
    title: "A migration filled the disk",
    text: "Rewriting 1.6 million rows in one migration used up the free space, and PostgreSQL stopped until it was started by hand.",
  },
  {
    id: "disk-full",
    from: "2026-10-22",
    to: "2026-11-03",
    title: "Disk full, database down for twelve days",
    text: "An automatic update filled a disk that was already low. PostgreSQL stopped, its one restart failed, and nothing tried again. It is now restarted until it comes up, and old update files are removed daily.",
    ifComplete: "The missing days were replayed afterwards from the logs on the Raspberry Pi, so the chart has no gap here.",
  },
];
