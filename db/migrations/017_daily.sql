-- One row per UTC day, so the site can show its whole history.
--
-- "How many attacks per day since the beginning" is a GROUP BY over 9.7M rows
-- of cowrie_events, about 90 seconds on this machine. The answer for a
-- finished day does not change, though, so it is worth writing down once:
-- thirteen months is 400 rows.
--
-- unique_ips and sessions are why this is a table of daily counts and not a
-- set of trigger-maintained counters like cowrie_asn_agg. A distinct count
-- cannot be incremented without remembering every value already seen that day,
-- which would mean one row per address per day. Reading one day through
-- idx_events_timestamp is cheap enough to do again instead.
--
-- Two tables, both tiny, both empty after this migration. Filling them here
-- would put 90 seconds of reading in the deploy path; that is
-- db/backfill/017_daily.sh, and the API works through whatever is missing on
-- its own if the script is never run (backend/daily.js).

CREATE TABLE IF NOT EXISTS cowrie_daily (
  day         date PRIMARY KEY,
  events      integer NOT NULL,
  -- Each event is one of: a password attempt, a typed command, or a bare
  -- connection. The forwarder sends one row per log line, so the three add up
  -- to events in practice, but nothing here enforces it.
  logins      integer NOT NULL,
  commands    integer NOT NULL,
  connections integer NOT NULL,
  unique_ips  integer NOT NULL,
  sessions    integer NOT NULL,
  counted_at  timestamp with time zone NOT NULL DEFAULT now()
);

-- A row with events = 0 means the day was counted and nothing is stored for
-- it, which on an open SSH port means an outage and not a quiet day. No row
-- at all means it has not been counted yet. The API keeps the two apart.

-- Days whose count is out of date.
--
-- The forwarder delivers late rather than never: after the 2026-10-22 outage
-- twelve days arrived at once, and a dead-letter replay in December delivered
-- events from November. Re-counting every old day on the chance that one of
-- them changed would be the full scan again, so ingest writes down which old
-- days a batch touched, in the same transaction as the events themselves, and
-- the next refresh counts just those.
CREATE TABLE IF NOT EXISTS cowrie_daily_stale (
  day       date PRIMARY KEY,
  marked_at timestamp with time zone NOT NULL
);

-- The API runs as cowrie_user and migrations run as postgres; see 010.
GRANT SELECT, INSERT, UPDATE ON cowrie_daily TO cowrie_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON cowrie_daily_stale TO cowrie_user;
