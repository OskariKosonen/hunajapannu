import { memo, useMemo } from "react";
import Panel from "./ui/Panel";
import Button from "./ui/Button";
import DataTable from "./ui/DataTable";
import TechniqueBadge from "./TechniqueBadge";
import { ReplayIcon, TimelineIcon } from "./ui/icons";
import { formatNumber } from "../lib/format";
import { summariseSession } from "../lib/explain";
import { inCommon, recap } from "../lib/shell/guide";
import { compareShort } from "../lib/shell/lookup";
import { shortTechniqueName } from "../hooks/useCatalogue";

/**
 * What the visitor did, set against what bots do, and then a real session to
 * open. The simulated part ends here and says so: the second panel is the
 * genuine article.
 */

const and = (items) =>
  items.map((item, i) => (
    <span key={item}>
      {i > 0 && (i === items.length - 1 ? " and " : ", ")}
      <span className="font-mono text-fg">{item}</span>
    </span>
  ));

const opening = ({ steps, shared, lookedUp }, login) => {
  const door =
    login.attempts == null
      ? "You logged in"
      : `You got in with a password bots have tried ${login.attempts === 1 ? "once" : `${formatNumber(login.attempts)} times`}`;
  if (!steps.length) return `${door} and ran nothing.`;
  const ran = `${door} and ran ${steps.length === 1 ? "one command" : `${steps.length} different commands`}.`;
  if (!lookedUp) return ran;
  if (steps.length === 1) return `${ran} ${shared ? "Bots have run it here too." : "No bot has run it here."}`;
  const count = shared === 0 ? "None" : shared === steps.length ? "All" : formatNumber(shared);
  return `${ran} ${count} of them ${shared === 1 ? "has" : "have"} also been run by bots here, word for word or with another address.`;
};

const TryRecap = ({ panelRef, entries, programs, login, mitreById, featured, onOpenSession, onNavigate, onRestart }) => {
  const result = useMemo(() => recap(entries), [entries]);
  const session = featured?.session;
  const events = useMemo(() => featured?.events ?? [], [featured]);
  const summary = useMemo(() => summariseSession(events), [events]);
  const common = useMemo(() => inCommon(programs, events), [programs, events]);

  const columns = useMemo(
    () => [
      {
        key: "line",
        header: "Your command",
        primary: true,
        render: (row) => (
          <div className="min-w-0">
            <div className="font-mono text-[0.8125rem] text-fg [overflow-wrap:anywhere]">
              {row.line}
              {row.times > 1 && <span className="text-fg-subtle"> ×{row.times}</span>}
            </div>
            {row.meaning && <p className="mt-0.5 text-xs text-fg-subtle">{row.meaning}</p>}
          </div>
        ),
      },
      {
        key: "tags",
        header: "Techniques",
        width: "13rem",
        render: (row) => (
          <span className="text-xs text-fg-muted">
            {row.tags.map((id) => shortTechniqueName(mitreById[id]?.name || id)).join(", ") || "—"}
          </span>
        ),
      },
      {
        key: "found",
        header: "Run by bots",
        align: "right",
        width: "13rem",
        className: "text-fg-muted",
        render: (row) => compareShort(row.found),
      },
    ],
    [mitreById]
  );

  return (
    <div className="space-y-4">
      <Panel
        ref={panelRef}
        tabIndex={-1}
        title="What you did"
        description={opening(result, login)}
        actions={
          <Button onClick={onRestart}>
            <ReplayIcon size={13} />
            Start again
          </Button>
        }
        footer={
          result.techniques.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1">MITRE ATT&CK techniques in your session</span>
              {result.techniques.map((id) => (
                <TechniqueBadge key={id} id={id} technique={mitreById[id]} />
              ))}
            </div>
          )
        }
        flush={result.steps.length > 0}
        className="focus:outline-none"
      >
        {result.steps.length > 0 && (
          <DataTable columns={columns} rows={result.steps} rowKey={(row) => row.line} maxHeight="none" />
        )}
      </Panel>

      <Panel
        title="Now a real one"
        description={
          session ? (
            <>
              {summary ?? "This session was recorded on the honeypot in the past week."}
              {common.length > 0 && <> Like you, it used {and(common)}.</>}
            </>
          ) : (
            "Every command on the Commands page was run on the honeypot by somebody else."
          )
        }
      >
        {session ? (
          <Button onClick={() => onOpenSession(session.session_id)}>
            <TimelineIcon size={13} />
            Open the recorded session
          </Button>
        ) : (
          <Button onClick={() => onNavigate("commands")}>Open Commands</Button>
        )}
      </Panel>
    </div>
  );
};

export default memo(TryRecap);
