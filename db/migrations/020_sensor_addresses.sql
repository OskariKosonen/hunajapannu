-- The public addresses the sensor has delivered from.
--
-- Some bots write the address of the machine they attack into the commands
-- they run on it, and the site publishes commands. For this machine that is
-- somebody's home address, so the API masks it on the way out
-- (backend/sensor-address.js).
--
-- Learned from the forwarder's own authenticated requests and kept here, for
-- two reasons. The repository is public, so the address cannot be written into
-- it. And a home connection gets a new address now and then, while the old one
-- stays in the commands that were captured under it.
--
-- One row per address ever used, so a handful.

CREATE TABLE IF NOT EXISTS sensor_addresses (
  address    inet PRIMARY KEY,
  first_seen timestamp with time zone NOT NULL DEFAULT now()
);

-- The API runs as cowrie_user and migrations run as postgres; see 010.
GRANT SELECT, INSERT ON sensor_addresses TO cowrie_user;
