#!/usr/bin/env bash
#
# Fills cowrie_daily: one row of counts per UTC day, from the first event to
# yesterday. Today belongs to the API, which recounts it every ten minutes.
#
# One GROUP BY over the whole table would be a single 90-second scan of 5.7 GB
# that pushes everything the API needs out of memory. This reads one day at a
# time through idx_events_timestamp, each in its own transaction, with a pause
# between them so live queries get the disk back.
#
# Resumable and safe to interrupt, because the table is the progress record: a
# day counted after it ended is done, everything else is still to do. A second
# run finds nothing left and says so. Safe beside the running API, which fills
# the same gaps with the same statement, only eight days at a time.
#
# The statement comes out of backend/lib/daily.js at run time, so the history
# and the live refresh cannot define a "login" differently.
#
# Usage:  db/backfill/017_daily.sh <psql invocation...>
#   e.g.  db/backfill/017_daily.sh sudo -u postgres psql -d cowrie_db
#
# Environment:
#   PAUSE=0.5     seconds to wait between days
#   RECOUNT=1     count every day again, not only the missing ones
#
# No disk floor, unlike the other backfills: this writes about 400 short rows.

set -euo pipefail

[ $# -gt 0 ] || { echo "usage: $0 <psql ...>" >&2; exit 2; }
PSQL=("$@")
PAUSE=${PAUSE:-0.5}
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

command -v node >/dev/null || { echo "node is required (the counting rules are in backend/lib/daily.js)" >&2; exit 1; }

# </dev/null because some psql wrappers forward stdin, and one that does would
# swallow whatever this script is reading.
q() { "${PSQL[@]}" -qtA -v ON_ERROR_STOP=1 -c "$1" </dev/null; }

# DAY stands in for the literal, which is substituted per day below.
COUNT_SQL="$(node -e "process.stdout.write(require('${REPO}/backend/lib/daily').countDaySql(\"DATE 'DAY'\"))")"
[ -n "$COUNT_SQL" ] || { echo "daily.js produced no statement" >&2; exit 1; }

# A count taken before its day was over is as good as missing.
PENDING="d.day IS NULL OR d.counted_at < (s.day + 1)::timestamp AT TIME ZONE 'UTC'"
[ "${RECOUNT:-0}" = "1" ] && PENDING="true"

echo "=== daily counts: cowrie_daily ==="
# Into a variable first: a failure inside <( ) is invisible to set -e, and
# "0 days to count" is the last thing to print when the database is down.
list="$(q "
  SELECT s.day
    FROM (SELECT generate_series(
                   (min(\"timestamp\") AT TIME ZONE 'UTC')::date,
                   (now() AT TIME ZONE 'UTC')::date - 1,
                   interval '1 day')::date AS day
            FROM cowrie_events) s
    LEFT JOIN cowrie_daily d ON d.day = s.day
   WHERE ${PENDING}
   ORDER BY s.day;")"
days=()
[ -z "$list" ] || mapfile -t days <<< "$list"

total=${#days[@]}
echo "  ${total} days to count, ${PAUSE}s apart"

n=0
for day in "${days[@]}"; do
  q "${COUNT_SQL//DAY/$day};" >/dev/null
  n=$(( n + 1 ))
  printf '\r  %d / %d  %s' "$n" "$total" "$day"
  [ "$n" -eq "$total" ] || sleep "$PAUSE"
done
[ "$total" -eq 0 ] || echo

echo "  done. ${n} days counted."
q "
  SELECT '  ' || count(*) || ' days in the table, ' || count(*) FILTER (WHERE events = 0)
         || ' of them with nothing stored, ' || COALESCE(sum(events), 0) || ' events'
    FROM cowrie_daily;"
