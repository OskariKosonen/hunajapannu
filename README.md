# hunajapannu.fi

An SSH honeypot running on a Raspberry Pi at home since November 2025, plus the pipeline, CI/CD and monitoring around it. Live at **[hunajapannu.fi](https://hunajapannu.fi)**.

| 9.7M | 37k | 13 months | 9 GB |
|:---:|:---:|:---:|:---:|
| attacks logged | attacker IPs | since it went online | PostgreSQL database |

**Stack:** Linux · systemd · Python · Node.js / Express · PostgreSQL · nginx · Cloudflare · GitHub Actions · React

![Dashboard](docs/dashboard.png)

[Cowrie](https://github.com/cowrie/cowrie) pretends to be a poorly secured Linux server. Bots log in, run commands and drop malware, and everything ends up in a public dashboard and API.

## Architecture

![Architecture](docs/architecture.svg)

- **Forwarder** ([`forwarder/`](forwarder/)): Python, no dependencies, runs under systemd. Tails Cowrie's JSON log and POSTs batches to the API. The file offset is saved only after a successful POST, so backend downtime delays events instead of losing them. Batches the API rejects go to a dead-letter file with a separate replay unit.
- **Hardening**: the forwarder runs as its own user with `NoNewPrivileges`, `ProtectSystem=strict` and `PrivateTmp`, and can write to one directory only ([unit file](forwarder/cowrie-forwarder.service)).
- **Backend** ([`backend/`](backend/), [`db/`](db/)): Express 5 and PostgreSQL 16 on a VPS, behind nginx and Cloudflare, run by pm2. GeoIP and VirusTotal enrichment.
- **Frontend** ([`frontend/`](frontend/)): React 19 + Vite, no chart library. Six questions and their answers: what a break-in looks like, who attacks, what they try, what they do once in, what they leave behind, and how it all runs. Plus a simulated shell to try it yourself.

## CI/CD and monitoring

- A push to `main` runs 272 integration checks against a real PostgreSQL 16 on a GitHub-hosted runner. If they pass, a self-hosted runner applies migrations, restarts the API and deploys the frontend.
- If the health check fails after a deploy, the code is rolled back automatically.
- Migrations are checksummed and applied once. Editing one that already ran fails the deploy.
- `/health` reports the age of the newest event and clock skew between the Pi and the server. A scheduled workflow polls it, because the likely failure is everything running but no data arriving.
- The Pi reports temperature, load, memory, disk and undelivered backlog every five minutes, from a thread that keeps running while delivery is stuck. [How it runs](https://hunajapannu.fi/?view=running#now) shows it, step by step along the pipeline.
- The database is dumped to the Pi every night. A dump replaces the oldest one only after its checksum matches.
- nginx, PostgreSQL, backup and update configuration is versioned in [`ops/`](ops/).
- Workflows: CI, deploy, ingest watchdog, VirusTotal enrichment, remote diagnostics ([`.github/workflows/`](.github/workflows/)).

## Incidents

Things that broke in production and what I changed afterwards. [How it runs](https://hunajapannu.fi/?view=running) shows them on a chart of every day, and on the step of the pipeline where each happened.

- **291 events stuck behind a size limit.** One attacker sent 260 commands of 100 kB each within two minutes. Batches were limited by row count, so eight of them grew past the 1 MB nginx accepts and were set aside. They are now limited by size as well, and the replay splits old ones.
- **A full disk stopped the database for twelve days.** The CI runner updated itself on a disk that was already low. PostgreSQL stopped, its one restart failed and nothing tried again. It now restarts itself, old runner files are removed daily, and an open alert reminds once a day. The missing days were replayed from the Pi's logs.
- **Ingestion silently stopped for four days.** Every service looked healthy, but Cloudflare had started returning 403 to the default `Python-urllib` User-Agent. Fixed the header, then added the data-age health check and the watchdog so it can't go unnoticed again. The three days it skipped were restored later from the Pi's logs.
- **12 hours down because of one long command.** An attacker sent a 4,792-byte command. The table was indexed on the command text and PostgreSQL btree entries max out around 2.7 kB, so the insert failed, the whole batch rolled back, and the forwarder retried it every minute. The table is now keyed on `sha256(command)`.
- **Green deploy over a failed migration.** The deploy script ended with `|| echo "(skipped/failed)"`, so a failed migration still reported success and an endpoint served an empty table for days. Migrations now fail the deploy and restore the previous revision.
- **A migration filled the disk.** Updating 1.6M rows in one migration took PostgreSQL down at 100% disk. Every UPDATE writes a new row version, and two partial indexes on the column blocked HOT updates. Dropping those indexes during the migration took the extra disk use from 176 MB per 75k rows to zero.

## Features

- Attack replays with each step explained in plain English, or not at all when the code is unsure
- A simulated shell where visitors play the attacker and see how often real bots ran the same command. Only hashes and known program names are sent
- A page for every attacker address: what it tried and ran, its SSH client, and how many others share it
- Daily history since November 2025, with outages marked and explained
- Site-wide search with Ctrl+K or `/`: pages, incidents, addresses, networks, commands, credentials, files, ATT&CK techniques
- World map of attack origins, drawn without a map library
- Public API, no key needed, rate-limited
- IOC export (IPs, URLs, commands, hashes) as JSON, CSV or text, optionally defanged
- Password lookup against the captured credentials using a 3-character hash prefix, [HIBP](https://haveibeenpwned.com/API/v3#SearchingPwnedPasswordsByRange)-style, so the password is never sent
- Command normalization that groups randomized attacker commands into templates
- Peer map of a Panchan P2P botnet: 2,000+ peers collected from peer lists the honeypot captured
- Session replay on the front page, choosing the recent session that best shows an attack from login to payload rather than the noisiest one
- Attack tools: SSH client banners and HASSH fingerprints, showing how many addresses one client build connects from
- Findings with their denominators: how many networks carry half of all attacks, and what shape the guessed passwords take

```sh
curl 'https://hunajapannu.fi/api/public/cowrie/summary'
curl 'https://hunajapannu.fi/api/public/cowrie/ips/158.51.96.38'
curl 'https://hunajapannu.fi/api/public/cowrie/iocs?type=ips&hours=24&format=txt&defang=1'
```

## Testing and running locally

272 integration checks in CI, plus 238 backend, 448 frontend and 61 forwarder unit tests.

```sh
tools/ci-local.sh                      # CI suite against a throwaway Postgres container
cd backend  && npm ci && npm test
cd frontend && npm ci && npm run dev
```

---

Built by [Oskari Kosonen](https://www.linkedin.com/in/oskari-kosonen-ba2589294/). MIT licensed. *Hunajapannu* is Finnish for honeypot.
