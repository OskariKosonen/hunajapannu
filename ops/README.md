# Server configuration

What runs on the VPS besides the application, kept here so that it is reviewed
and versioned like the rest. Deploys do not install these files: they need
root, and the deploy account does not have it.

| File | Installed as | Why |
|---|---|---|
| [`nginx/hunajapannu.fi`](nginx/hunajapannu.fi) | `/etc/nginx/sites-available/hunajapannu.fi` | Long-lived caching for hashed assets, compression, a real 404 for missing ones |
| [`nginx/security-headers.conf`](nginx/security-headers.conf) | `/etc/nginx/snippets/hunajapannu-security-headers.conf` | Content Security Policy and friends. The site displays text written by attackers |
| [`nginx/cloudflare-realip.conf`](nginx/cloudflare-realip.conf) | `/etc/nginx/conf.d/cloudflare-realip.conf` | Per-visitor rate limiting behind Cloudflare, without logging visitor addresses |
| [`postgresql/tuning.conf`](postgresql/tuning.conf) | `/etc/postgresql/16/main/conf.d/tuning.conf` | Settings sized to the machine instead of the packaged defaults |
| [`backup/`](backup/) | `/usr/local/sbin`, `/etc/systemd/system` | Nightly dump streamed to the Raspberry Pi, checksummed before older ones are pruned |
| [`apt/20auto-upgrades`](apt/20auto-upgrades) | `/etc/apt/apt.conf.d/20auto-upgrades` | Daily security updates |
| [`warm-cache.sh`](warm-cache.sh) | run from cron every two minutes | Keeps the slow queries out of visitors' way |

The PostgreSQL restart policy is in [`db/systemd/`](../db/systemd/).

## Restoring a backup

The dumps are in PostgreSQL's custom format, so one table can be restored on
its own.

```sh
createdb cowrie_db
pg_restore --no-owner --role=cowrie_user -d cowrie_db cowrie_db-<timestamp>.dump
```
