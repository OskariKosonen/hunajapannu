import { memo } from "react";
import CommandText from "./CommandText";
import DataTable from "./ui/DataTable";
import ListFooter from "./ui/ListFooter";
import { useShowMore } from "../hooks/useShowMore";
import { formatDate, formatNumber } from "../lib/format";
import { plural } from "../lib/parts";
import { describeProbe } from "../lib/probeRules";

const Check = ({ row }) => {
  const { title, also } = describeProbe(row.probe_rules);
  return <CommandText command={row.command} title={title} note={also} />;
};

const COLUMNS = [
  { key: "command", header: "What it checks, and the command", phone: "title", render: (r) => <Check row={r} /> },
  {
    key: "probe_score",
    header: "Score",
    align: "right",
    width: "9%",
    phone: "aside",
    className: "text-fg",
    render: (r) => r.probe_score,
    phoneRender: (r) => `score ${r.probe_score}`,
  },
  { key: "last_seen", header: "Last run", align: "right", width: "13%", phone: "hide", className: "text-fg-muted", render: (r) => formatDate(r.last_seen) },
  { key: "total", header: "Times run", align: "right", width: "12%", phone: "hide", className: "text-fg-muted", render: (r) => formatNumber(r.total) },
  {
    key: "unique_ips",
    header: "Addresses",
    align: "right",
    width: "11%",
    phone: "line",
    className: "text-fg-muted",
    render: (r) => formatNumber(r.unique_ips),
    phoneRender: (r) => `${plural(r.total, "time")}, from ${plural(r.unique_ips, "address", "addresses")}`,
  },
];

/**
 * Commands that look like somebody checking whether the machine is real, by
 * what they check. The score is shown and not a verdict, because the evidence
 * varies: naming a honeypot is decisive, reading the processor is not.
 */
const ProbesTable = ({ api }) => {
  const page = useShowMore(api.rows, { step: 8, searchable: false, name: "probes" });
  return (
    <>
      <DataTable
        label="Checks for a honeypot"
        className="mt-7"
        columns={COLUMNS}
        rows={page.shown}
        rowKey={(r) => r.command}
        loading={api.loading}
        error={api.error}
        errorLabel="Could not load the checks"
        onRetry={api.refetch}
        emptyTitle="No command has scored high enough yet."
        skeletonRows={8}
        skeletonRowClass="h-[190px] md:h-[130px]"
      />
      {page.footer && <ListFooter {...page.footer} />}
    </>
  );
};

export default memo(ProbesTable);
