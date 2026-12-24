import { memo } from "react";
import Panel from "../components/ui/Panel";
import { Skeleton } from "../components/ui/states";
import { ExternalIcon } from "../components/ui/icons";
import VitalChart from "../components/VitalChart";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi } from "../hooks/useApi";
import { useApiDown } from "../hooks/useApiStatus";
import { useNow } from "../hooks/useRefresh";
import { API } from "../lib/api";
import { formatBytes, formatClock, formatDate, formatNumber } from "../lib/format";
import { formatSpan, headline, secondsSince } from "../lib/status";

/**
 * Whether the pipeline works, for somebody who has never run one.
 *
 * One sentence first. Then the three places it can break, in the order an
 * event passes through them, with every figure saying what it is and what
 * would be bad.
 */

const REPO = "https://github.com/OskariKosonen/hunajapannu";
const WATCHDOG = `${REPO}/blob/main/.github/workflows/ingest-watchdog.yml`;
const LINK = "inline-flex items-center gap-1 text-accent hover:underline underline-offset-2";

/** A figure, its name, and what it means. */
const Row = ({ label, value, children }) => (
  <div className="py-3 first:pt-0 last:pb-0">
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-sm text-fg">{label}</dt>
      <dd className="text-right text-sm font-medium tabular-nums text-fg">{value}</dd>
    </div>
    {children && <dd className="mt-0.5 max-w-prose text-xs text-fg-subtle">{children}</dd>}
  </div>
);
const Rows = ({ children }) => <dl className="divide-y divide-line/70">{children}</dl>;

const ago = (ts, now) => {
  const s = secondsSince(ts, now);
  return s == null ? "—" : `${formatSpan(s)} ago`;
};
const percent = (v) => (v == null ? "—" : `${Math.round(v)}%`);
const degrees = (v) => (v == null ? "—" : `${v.toFixed(1)} °C`);

const Headline = ({ verdict, checkedAt, stale }) => (
  <section aria-label="Overall" className="rounded-lg border border-line bg-surface px-4 py-4 sm:px-5 sm:py-5">
    {/* The height of two lines of detail, which is what most faults need. */}
    <div className="min-h-[4.75rem]">
      {verdict ? (
        <>
          <h2 className="flex items-start gap-3 text-xl font-semibold text-fg sm:text-2xl">
            <span
              className={`mt-[0.6rem] h-2.5 w-2.5 shrink-0 rounded-full sm:mt-[0.7rem] ${verdict.ok ? "bg-accent" : "bg-warn"}`}
              aria-hidden="true"
            />
            {verdict.title}
          </h2>
          <p className="mt-1 max-w-3xl pl-[1.375rem] text-sm leading-relaxed text-fg-muted">{verdict.detail}</p>
        </>
      ) : (
        <Skeleton rows={2} className="max-w-md pt-2" />
      )}
    </div>
    <p className="mt-3 border-t border-line pt-3 text-xs text-fg-subtle">
      {checkedAt && (
        <>
          {stale ? "Last checked" : "Checked"} at <span className="tabular-nums">{formatClock(checkedAt)}</span>.{" "}
        </>
      )}
      GitHub runs the same check every 30 minutes and opens an issue if events stop, the database goes down or the disk
      runs low.{" "}
      <a className={LINK} href={WATCHDOG} target="_blank" rel="noreferrer">
        The watchdog <ExternalIcon size={11} />
      </a>
    </p>
  </section>
);

const SensorPanel = ({ sensor, eventsArriving, now }) => {
  const s = sensor.latest;
  if (!s) {
    return (
      <Panel title="Sensor" description="The Raspberry Pi at home that runs the honeypot.">
        <p className="max-w-prose text-sm text-fg-muted">
          {sensor.state === "unknown" ? (
            "Its health reports cannot be read right now."
          ) : (
            <>
              No health report from it yet. It sends one every five minutes, starting when its own software is next
              updated.{eventsArriving && " Events from it are arriving, so the honeypot itself is running."}
            </>
          )}
        </p>
      </Panel>
    );
  }

  const day = secondsSince(sensor.reportingSince, now) >= 86_400;
  const charts = ["cpuTempC", "load1", "memUsedPercent"].some((f) => sensor.series.some((p) => p[f] != null));

  return (
    <Panel title="Sensor" description="The Raspberry Pi at home that runs the honeypot. It reports on itself every five minutes.">
      <div className={charts ? "grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}>
        <Rows>
          <Row label="Last report" value={ago(s.at, now)}>
            {sensor.heartbeats24h != null &&
              (day
                ? `${formatNumber(sensor.heartbeats24h)} reports in the last 24 hours. One every five minutes makes 288.`
                : "It started reporting less than a day ago.")}
          </Row>
          <Row label="Running without a restart" value={formatSpan(s.uptimeSeconds)} />
          <Row label="Processor temperature" value={degrees(s.cpuTempC)}>
            A Raspberry Pi slows itself down at 80 °C.
          </Row>
          <Row
            label="Processor load"
            value={s.load1 == null ? "—" : `${s.load1.toFixed(2)}${s.cpuCount ? ` of ${s.cpuCount}` : ""}`}
          >
            How many of its processor cores are busy, averaged over a minute.
          </Row>
          <Row label="Memory in use" value={percent(s.memUsedPercent)} />
          <Row label="Storage in use" value={percent(s.diskUsedPercent)}>
            The system and the honeypot's own logs.
          </Row>
        </Rows>
        {charts && (
          <div className="grid content-start gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-1">
            <p className="-mb-3 text-xs text-fg-subtle sm:col-span-full">
              The last 24 hours, in half-hour averages. A break in a line is a time without reports.
            </p>
            <VitalChart label="Temperature" series={sensor.series} field="cpuTempC" span={10} format={degrees} />
            <VitalChart label="Load" series={sensor.series} field="load1" span={1} format={(v) => v.toFixed(2)} />
            <VitalChart label="Memory in use" series={sensor.series} field="memUsedPercent" span={20} format={percent} />
          </div>
        )}
      </div>
    </Panel>
  );
};

const DeliveryPanel = ({ delivery, latest, now }) => (
  <Panel
    title="Delivery"
    description="A small program on the Raspberry Pi reads the honeypot's log and sends it here. Nothing counts as sent until the server has confirmed it."
  >
    <Rows>
      <Row label="Newest event" value={ago(delivery.lastEventAt, now)}>
        Attacks come in around the clock. {formatSpan(delivery.staleAfterSeconds)} without one counts as a fault.
      </Row>
      <Row
        label="From the honeypot to the database"
        value={delivery.lagSeconds == null ? "—" : delivery.lagSeconds < 1 ? "under a second" : formatSpan(delivery.lagSeconds)}
      >
        The median delay of the 200 newest events. They are sent in small batches every few seconds.
      </Row>
      {latest && (
        <>
          <Row label="Waiting to be sent" value={formatBytes(latest.backlogBytes)}>
            Log that is not confirmed yet. It grows while the server cannot be reached and drains by itself afterwards.
          </Row>
          <Row label="Set aside" value={latest.deadletterBatches == null ? "—" : countBatches(latest.deadletterBatches)}>
            Batches the server refused outright. They are kept and sent again after a fix, so one bad batch cannot hold
            up the rest.
          </Row>
          {latest.lastDeliveryAt && (
            <Row label="Last confirmed delivery" value={ago(latest.lastDeliveryAt, now)}>
              As of the last health report.
            </Row>
          )}
        </>
      )}
    </Rows>
  </Panel>
);
const countBatches = (n) => (n === 0 ? "none" : `${formatNumber(n)} ${n === 1 ? "batch" : "batches"}`);

const ServerPanel = ({ api, database }) => (
  <Panel title="API and database" description="A small rented server stores the events and answers this website.">
    <Rows>
      <Row label="API running for" value={formatSpan(api.uptimeSeconds)}>
        It restarts whenever a new version is deployed.
      </Row>
      {api.commit && (
        <Row
          label="Version"
          value={
            <a className={`${LINK} font-mono`} href={`${REPO}/commit/${api.commit}`} target="_blank" rel="noreferrer">
              {api.commit} <ExternalIcon size={12} />
            </a>
          }
        >
          {api.deployedAt
            ? `Deployed ${formatDate(api.deployedAt)} at ${formatClock(api.deployedAt)}. The link shows what changed.`
            : "The link shows what changed."}
        </Row>
      )}
      <Row label="Database" value={database.up ? "answering" : "not answering"}>
        {database.sizeBytes != null && `${formatBytes(database.sizeBytes)} of events and what has been worked out from them.`}
      </Row>
      <Row label="Free disk space" value={percent(database.diskFreePercent)}>
        {database.diskLow
          ? "Low. The database stops if the disk fills up."
          : "The database stops if this runs out. That has happened, so there is now a warning well before it."}
      </Row>
    </Rows>
  </Panel>
);

const LoadingPanels = () => (
  <>
    <Panel title="Sensor">
      <Skeleton rows={12} className="min-h-[23rem]" />
    </Panel>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Delivery">
        <Skeleton rows={9} className="min-h-[19rem]" />
      </Panel>
      <Panel title="API and database">
        <Skeleton rows={9} className="min-h-[19rem]" />
      </Panel>
    </div>
  </>
);

const StatusView = () => {
  const { raw: status, loading, error } = useApi(API.STATUS);
  const now = useNow(5000);
  const failed = Boolean(error);
  const apiDown = useApiDown();

  return (
    <div className="space-y-4">
      <Headline
        verdict={headline(failed ? null : status, failed, now, apiDown)}
        checkedAt={status?.checkedAt}
        stale={failed}
      />
      {!status ? (
        loading && <LoadingPanels />
      ) : (
        <>
          <ErrorBoundary name="Sensor">
            <SensorPanel sensor={status.sensor} eventsArriving={status.delivery.stale === false} now={now} />
          </ErrorBoundary>
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <ErrorBoundary name="Delivery">
              <DeliveryPanel delivery={status.delivery} latest={status.sensor.latest} now={now} />
            </ErrorBoundary>
            <ErrorBoundary name="API and database">
              <ServerPanel api={status.api} database={status.database} />
            </ErrorBoundary>
          </div>
        </>
      )}
    </div>
  );
};

export default memo(StatusView);
