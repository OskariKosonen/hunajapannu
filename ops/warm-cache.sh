#!/usr/bin/env bash
# Keeps the endpoints the site opens with in the API's cache. Run from admin's
# crontab every two minutes.
#
# It replaces a script that warmed parameters the site no longer asks for,
# through Cloudflare, with a two-second limit the slowest queries always
# exceeded, and logged every success: 58 MB by 2026-12-24. This one talks to the
# API directly and logs only failures, to the journal.
set -uo pipefail

exec 9>/tmp/hunajapannu-warm-cache.lock
flock -n 9 || exit 0

BASE=http://localhost:3001/api/public/cowrie
# The query strings match what frontend/src asks for, because they are part of
# the cache key.
PATHS=(
  summary
  events-per-hour?hours=24
  sessions/featured
  mitre
  "top-countries?limit=5"
  "top-countries?limit=200"
  "top-asn?limit=50"
  "creds?limit=5"
  "creds?limit=100"
  "commands?limit=5"
  "files?limit=50"
  "payload-hosts?limit=25"
  "peers?limit=100"
  "probes?limit=50"
  creds/anatomy
  origins/concentration
  clients
  tunnels
)

for path in "${PATHS[@]}"; do
  code=$(curl -sS -o /dev/null -m 30 -w '%{http_code}' "$BASE/$path" 2>&1)
  # A quiet week has no featured session, which is a 404 and not a failure.
  [[ $code == 200 || ($code == 404 && $path == "sessions/featured") ]] ||
    logger -t hunajapannu-warm-cache "$path answered $code"
done
