import { memo } from "react";
import Pipeline from "./Pipeline";
import VitalChart from "./VitalChart";
import Parts from "./ui/Parts";
import Section from "./ui/Section";
import { useApi } from "../hooks/useApi";
import { useNow } from "../hooks/useRefresh";
import { API } from "../lib/api";
import { workingHeading } from "../lib/answers";
import { formatClock } from "../lib/format";

/**
 * Whether the pipeline works, for somebody who has never run one: yes or no in
 * a sentence, then every step with its own readings, then the past day of the
 * Raspberry Pi.
 */

const VITALS = [
  { label: "Temperature", field: "cpuTempC", span: 10, unit: " °C", format: (v) => v.toFixed(1) },
  { label: "Load", field: "load1", span: 1, format: (v) => v.toFixed(2) },
  { label: "Memory in use", field: "memUsedPercent", span: 20, unit: "%", format: (v) => String(Math.round(v)) },
];

const PastDay = ({ series }) => {
  if (series && !VITALS.some(({ field }) => series.some((p) => p[field] != null))) return null;
  return (
    <div className="mt-14">
      <h3 className="text-xl font-medium tracking-[-0.018em]">The Raspberry Pi over the past 24 hours</h3>
      <div className="mt-5 grid min-h-[272px] gap-x-12 gap-y-7 md:min-h-[86px] md:grid-cols-3">
        {series && VITALS.map((v) => <VitalChart key={v.field} series={series} {...v} />)}
      </div>
      <p className="mt-4 text-sm text-fg-subtle">Half-hour averages. A break in a line is a time without reports.</p>
    </div>
  );
};

const SystemStatus = () => {
  const { raw: status, error } = useApi(API.STATUS);
  const now = useNow(5000);
  const failed = Boolean(error);
  const answer = workingHeading(failed ? null : status, failed, now);
  // "Yes" needs nothing more. A fault says what it means for the data.
  const detail = answer.state === "changed" ? answer.detail : "";

  return (
    <Section
      id="now"
      question="Is it working right now?"
      title={<Parts parts={answer.parts} />}
      minLines={[2, 1]}
      lede={
        <>
          {detail && <span className="mb-4 block text-fg">{detail}</span>}
          These are the steps an event passes on its way here, with what each one reports. The yellow numbers are the incidents above,
          where they happened.
        </>
      }
    >
      <Pipeline status={status} failed={failed} now={now} />
      {(status || !failed) && <PastDay series={status?.sensor.series} />}
      <p className="mt-2 min-h-[23px] text-sm tabular-nums text-fg-subtle">
        {status &&
          (failed
            ? `The readings are from ${formatClock(status.checkedAt)}, the last time the API answered.`
            : `Checked at ${formatClock(status.checkedAt)}, and again every two minutes.`)}
      </p>
    </Section>
  );
};

export default memo(SystemStatus);
