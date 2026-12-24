-- Counts the days again whose figures do not add up.
--
-- Every event is a login attempt, a command or a bare connection, so the three
-- columns of cowrie_daily sum to its events. For days up to 25 July 2026 they
-- do not: those rows were stored with an empty string for a missing command,
-- and the count took '' for a command (fixed in backend/lib/daily.js).
--
-- This only marks the days. The API already recounts marked days a few at a
-- time (backend/daily.js), which is a few hours for these and nothing in the
-- deploy path.

INSERT INTO cowrie_daily_stale (day, marked_at)
SELECT day, now() FROM cowrie_daily
 WHERE logins + commands + connections <> events
ON CONFLICT (day) DO UPDATE SET marked_at = EXCLUDED.marked_at;
