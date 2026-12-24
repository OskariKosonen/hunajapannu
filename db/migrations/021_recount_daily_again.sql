-- Counts the same days as 019 again.
--
-- 019 blamed empty strings. The rows are not empty: they hold Cowrie's log
-- messages, which the record classes (013) already tell apart from commands and
-- the daily count did not ask about. The recount after 019 therefore arrived at
-- the same figures. backend/lib/daily.js now uses the classes.

INSERT INTO cowrie_daily_stale (day, marked_at)
SELECT day, now() FROM cowrie_daily
 WHERE logins + commands + connections <> events
ON CONFLICT (day) DO UPDATE SET marked_at = EXCLUDED.marked_at;
