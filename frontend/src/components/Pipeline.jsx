import { memo } from "react";
import HereLink from "./ui/HereLink";
import OutLink from "./ui/OutLink";
import { cx } from "../lib/cx";
import { PIPELINE_STEPS, incidentsAtStep } from "../lib/incidents";
import { incidentAnchor } from "../lib/siteSearch";
import { stepReadings } from "../lib/status";

/**
 * The way an event takes from the honeypot to this page: what each step does,
 * the incidents that happened there, and what it reports right now. A row on a
 * wide screen, a column on a narrow one, and the same elements for both.
 *
 * The descriptions follow the README, which is the source of truth for them:
 * change one, change both.
 *
 * @param {object|null} status   /status, the last good answer if it now fails
 * @param {boolean} failed
 * @param {number} now
 */

const WHAT = {
  honeypot: (
    <>
      <OutLink href="https://github.com/cowrie/cowrie">Cowrie</OutLink> on a Raspberry Pi with a home broadband connection.
      Takes SSH and Telnet logins and records every command, password and download.
    </>
  ),
  forwarder:
    "Python with no dependencies, on the same Pi. Moves on in the log only when a delivery is confirmed, so downtime delays events instead of losing them.",
  api: "Express 5 behind nginx and Cloudflare. Adds country, network and VirusTotal results, groups commands and tags them with ATT&CK techniques.",
  database: "PostgreSQL 16. Keeps every event, and running totals so that no page has to count millions of rows.",
  site: "React 19 and Vite, with the charts drawn by hand. Reads the public API below and nothing else.",
};

const Reading = ({ label, value, note, href, fault }) => (
  <div className="border-t border-line py-1.5 nav:py-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
      <dt className="whitespace-nowrap text-fg-muted">{label}</dt>
      <dd className={cx("ml-auto whitespace-nowrap font-medium tabular-nums", fault ? "text-danger" : "text-fg")}>
        {href ? (
          <OutLink href={href} aria-label={`Commit ${value} on GitHub`} className="mono -my-0.5 inline-block py-0.5">
            {value}
          </OutLink>
        ) : (
          (value ?? " ")
        )}
      </dd>
    </div>
    {note && <dd className={cx("text-2xs", fault ? "text-fg" : "text-fg-subtle")}>{note}</dd>}
  </div>
);

const Step = ({ step, readings, last }) => {
  const fault = readings.rows.some((r) => r.fault);
  // Green is a claim, so only for a step that has answered.
  const known = readings.rows.some((r) => r.value != null);
  return (
    <li className="relative pb-9 pl-8 last:pb-0 nav:row-span-2 nav:grid nav:grid-rows-subgrid nav:pb-0 nav:pl-0 nav:pt-10">
      {/* The line, as far as the next step. */}
      {!last && (
        <span
          aria-hidden="true"
          className="absolute -bottom-2 left-[5px] top-2 w-0.5 bg-data nav:-right-8 nav:bottom-auto nav:left-0 nav:top-[11px] nav:h-0.5 nav:w-auto"
        />
      )}
      <span
        aria-hidden="true"
        className={cx("absolute left-0 top-[7px] h-3 w-3 rounded-full nav:top-1.5", fault ? "bg-danger" : known ? "bg-accent" : "bg-line-strong")}
      />
      <div>
        <div className="flex min-h-7 flex-wrap items-center gap-x-4">
          <h3 className="text-xl font-medium leading-7 tracking-[-0.018em]">{step.label}</h3>
          <Incidents step={step} />
        </div>
        <p className="mt-1 max-w-[36em] text-sm text-fg-muted">{WHAT[step.id]}</p>
      </div>
      <div className="mt-4 max-w-[36em]">
        {readings.text && <p className="border-t border-line py-2 text-sm text-fg-muted">{readings.text}</p>}
        {readings.rows.length > 0 && (
          <dl>
            {readings.rows.map((r) => (
              <Reading key={r.label} {...r} />
            ))}
          </dl>
        )}
      </div>
    </li>
  );
};

/** The numbers of what broke here, on the line itself where there is room for it. */
const Incidents = ({ step }) => {
  const list = incidentsAtStep(step.id);
  if (list.length === 0) return null;
  return (
    <span className="flex bg-canvas nav:absolute nav:left-7 nav:top-0 nav:px-1.5">
      {list.map((i) => (
        <HereLink
          key={i.id}
          hash={incidentAnchor(i)}
          plain
          aria-label={`Incident ${i.number}: ${i.title}`}
          className="flex h-11 min-w-9 items-center justify-center font-semibold tabular-nums text-honey hover:underline nav:h-6 nav:min-w-6"
        >
          {i.number}
        </HereLink>
      ))}
    </span>
  );
};

const Pipeline = ({ status, failed, now }) => {
  const readings = stepReadings(status, { failed, now });
  return (
    <div id="pipeline" className="mt-[clamp(32px,3.6vw,52px)]">
      <div className="grid grid-cols-5 gap-x-8 pb-4 text-sm text-fg-subtle max-nav:hidden" aria-hidden="true">
        <span className="col-span-2">At home in Finland</span>
        <span className="col-span-3">On a rented server</span>
      </div>
      <ol className="nav:grid nav:grid-cols-5 nav:gap-x-8" aria-label="From the honeypot to this page">
        {PIPELINE_STEPS.map((step, i) => (
          <Step key={step.id} step={step} readings={readings[step.id]} last={i === PIPELINE_STEPS.length - 1} />
        ))}
      </ol>
    </div>
  );
};

export default memo(Pipeline);
