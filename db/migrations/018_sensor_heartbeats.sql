-- How the Raspberry Pi itself is doing, reported every five minutes.
--
-- Everything the server knows about the sensor so far is inferred from events
-- arriving. That cannot tell a quiet hour from a stuck forwarder, and says
-- nothing about a Pi that is overheating or filling its card. The forwarder
-- now posts a small heartbeat beside the events.
--
-- 288 rows a day, pruned to 90 days on every insert, so it settles at about
-- 26,000 rows and a few megabytes.
--
-- Every reading is nullable: a probe that fails on some future kernel or
-- board leaves a gap in one column and not a missing heartbeat.

CREATE TABLE IF NOT EXISTS sensor_heartbeats (
  -- The server's clock, not the Pi's. "When did we last hear from it" has to
  -- hold up when the Pi's clock is the thing that is wrong (2026-08-15). It
  -- also serves as the key: one sensor, one heartbeat every few minutes.
  received_at         timestamp with time zone PRIMARY KEY DEFAULT now(),
  uptime_seconds      bigint,
  cpu_temp_c          real,
  load1               real,
  cpu_count           smallint,
  mem_used_percent    real,
  disk_used_percent   real,
  -- Bytes of Cowrie's log past the last saved offset, rotated files included.
  backlog_bytes       bigint,
  deadletter_batches  integer,
  last_delivery_at    timestamp with time zone
);

-- DELETE for the pruning, which the API does itself.
GRANT SELECT, INSERT, DELETE ON sensor_heartbeats TO cowrie_user;
