import { memo } from "react";
import Panel from "../components/ui/Panel";
import IocExport from "../components/IocExport";
import ApiReferencePanel from "../components/ApiReferencePanel";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { ExternalIcon } from "../components/ui/icons";
import { API } from "../lib/api";
import topologySvg from "../assets/topology.svg";
import { formatLongDate } from "../lib/format";

/**
 * How the project is built, how it ships, and what has gone wrong.
 *
 * The dashboard shows what the honeypot catches; this page shows the
 * engineering around it. The copy follows the README, which is the source of
 * truth for these facts: change one, change both.
 */

const PARTS = [
  {
    name: "Sensor",
    text: "Cowrie on a Raspberry Pi on a home broadband connection. It accepts SSH and Telnet logins and records every command, credential and download.",
  },
  {
    name: "Forwarder",
    text: "Python with no dependencies, under systemd. It tails Cowrie's JSON log and posts batches to the API, saving its file offset only after a successful post, so API downtime delays events instead of losing them. Rejected batches go to a dead-letter file with its own replay unit. It runs as its own user with `NoNewPrivileges`, `ProtectSystem=strict` and `PrivateTmp`, and can write to one directory.",
  },
  {
    name: "API and database",
    text: "Express 5 and PostgreSQL 16 on a VPS, behind nginx and Cloudflare, run by pm2. Events get GeoIP and VirusTotal enrichment, and commands are grouped into templates and tagged with MITRE ATT&CK techniques.",
  },
  {
    name: "This site",
    text: "React 19 and Vite. Everything on it comes from the public API listed below.",
  },
];

const SHIPPING = [
  "A push to main runs the integration checks against a real PostgreSQL 16 on a GitHub-hosted runner. If they pass, a self-hosted runner applies migrations, restarts the API and deploys the frontend.",
  "If the health check fails after a deploy, the code is rolled back automatically.",
  "Migrations are checksummed and applied once. Editing one that has already run fails the deploy.",
  "`/health` reports the age of the newest event and the clock skew between the Pi and the server. A scheduled workflow polls it, because the likely failure is everything running but no data arriving.",
  "The Pi reports its temperature, load, memory, disk and undelivered events every five minutes, from a thread that keeps running while delivery is stuck. The System status page shows it.",
  "The database is copied to the Raspberry Pi every night. A copy replaces the oldest one only after its checksum matches.",
  "The nginx, PostgreSQL and backup configuration is versioned in the repository with everything else.",
];

const COMMIT = "https://github.com/OskariKosonen/hunajapannu/commit/";

// Newest first. Every date and figure is in the linked commit.
const INCIDENTS = [
  {
    date: "2026-11-13",
    title: "291 events stuck behind a size limit",
    lost: "Nothing lost, six weeks late",
    text: "One attacker sent 260 commands of 100 kB each within two minutes. Batches were limited by row count, so eight of them grew past the 1 MB that nginx accepts and were set aside.",
    change: "Batches are now limited by size as well, and the replay splits the ones already set aside.",
    commit: "b357806",
  },
  {
    date: "2026-10-22",
    title: "A full disk stopped the database for twelve days",
    lost: "Missing days restored from the Pi's own logs",
    text: "The CI runner updated itself on a disk that was already low. PostgreSQL stopped, its one restart failed and nothing tried again. The alert opened an issue, then every later run passed because the issue was already open.",
    change: "PostgreSQL restarts itself, old runner files are removed daily, the disk alert leaves days instead of an hour, and an open incident now reminds once a day.",
    commit: "8128102",
  },
  {
    date: "2026-09-22",
    title: "A migration filled the disk",
    lost: "API down until the database was started by hand",
    text: "Updating 1.6M rows in one migration took PostgreSQL to 100% disk. Every UPDATE writes a new row version, and two partial indexes on the column blocked HOT updates.",
    change: "Large rewrites moved out of the deploy, and dropping those indexes first took the extra disk use from 176 MB per 75k rows to zero. Free space is now monitored.",
    commit: "df68a20",
  },
  {
    date: "2026-09-06",
    title: "Twelve hours down because of one long command",
    lost: "Events delayed, then delivered",
    text: "An attacker sent a 4,792-byte command. The table was indexed on the command text and a PostgreSQL btree entry stops at about 2.7 kB, so the insert failed, the whole batch rolled back, and the forwarder retried it every minute.",
    change: "The table is keyed on `sha256(command)`, which has no length limit.",
    commit: "c32a67b",
  },
  {
    date: "2026-08-12",
    title: "A green deploy over a failed migration",
    lost: "One endpoint served an empty table for days",
    text: "The deploy script ended with `|| echo \"(skipped/failed)\"`, so a migration that failed still reported success.",
    change: "A failed migration fails the deploy and restores the previous revision. CI checks what the API returns, not only that it answers.",
    commit: "3223ff8",
  },
  {
    date: "2026-08-11",
    title: "Ingestion silently stopped for four days",
    lost: "Three missing days restored in December",
    text: "Every service looked healthy, but Cloudflare had started returning 403 to the default Python-urllib User-Agent, so every batch was refused before it reached the API.",
    change: "Fixed the header, then added a health check on the age of the newest event and a watchdog that polls it. The forwarder also follows rotated logs now, which it did not then.",
    commit: "8a4cbdc",
  },
];

const LINK = "inline-flex items-center gap-1 text-accent hover:underline underline-offset-2";

/** Renders `backticked` spans of the copy as inline code. */
const Prose = ({ text }) =>
  text.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") ? (
      <code key={i} className="rounded bg-surface-3 px-1 py-px font-mono text-[0.8125rem] text-fg">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    )
  );

const AboutView = () => (
  <div className="space-y-4">
    <Panel title="How it is built">
      <div className="overflow-x-auto custom-scrollbar rounded-md border border-line bg-canvas p-3 sm:p-4">
        <img
          src={topologySvg}
          alt="Pipeline: botnets reach the Cowrie honeypot on a Raspberry Pi, a forwarder posts events to an Express API on a VPS, which stores them in PostgreSQL and serves this site through nginx."
          // Intrinsic size, so the browser reserves the space before the
          // image arrives instead of pushing the text below it down.
          width={1280}
          height={400}
          className="min-w-[640px] w-full h-auto"
        />
      </div>
      <dl className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {PARTS.map((p) => (
          <div key={p.name}>
            <dt className="text-sm font-medium text-fg">{p.name}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-fg-muted"><Prose text={p.text} /></dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a className={LINK} href="https://github.com/OskariKosonen/hunajapannu" target="_blank" rel="noreferrer">
          Source on GitHub <ExternalIcon size={12} />
        </a>
        <a className={LINK} href="https://github.com/cowrie/cowrie" target="_blank" rel="noreferrer">
          Cowrie <ExternalIcon size={12} />
        </a>
      </p>
    </Panel>

    <Panel title="Incidents" description="Things that broke in production, and what changed afterwards." flush>
      <ol className="divide-y divide-line/70">
        {INCIDENTS.map((i) => (
          <li key={i.date} className="grid gap-x-8 gap-y-2 px-4 py-4 sm:px-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <div className="text-sm">
              <time dateTime={i.date} className="font-medium tabular-nums text-fg">
                {formatLongDate(i.date)}
              </time>
              <div className="mt-0.5 text-fg-subtle">{i.lost}</div>
            </div>
            <div className="max-w-3xl text-sm leading-relaxed text-fg-muted">
              <h3 className="font-medium text-fg">{i.title}</h3>
              <p className="mt-0.5"><Prose text={i.text} /></p>
              <p className="mt-1.5">
                <span className="text-fg">Since then: </span>
                <Prose text={i.change} />{" "}
                <a className={LINK} href={COMMIT + i.commit} target="_blank" rel="noreferrer" aria-label={`Commit ${i.commit} on GitHub`}>
                  <span className="font-mono text-xs">{i.commit}</span>
                </a>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>

    <Panel title="Shipping and monitoring">
      <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {SHIPPING.map((t) => (
          <li key={t} className="flex gap-3 text-sm leading-relaxed text-fg-muted">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-fg-subtle" aria-hidden="true" />
            <span><Prose text={t} /></span>
          </li>
        ))}
      </ul>
    </Panel>

    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <ErrorBoundary name="Export indicators">
        <IocExport endpoint={API.IOCS} />
      </ErrorBoundary>
      <ErrorBoundary name="Public API">
        <ApiReferencePanel />
      </ErrorBoundary>
    </div>
  </div>
);

export default memo(AboutView);
