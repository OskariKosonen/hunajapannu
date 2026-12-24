import { memo, useMemo } from "react";
import Badge from "./ui/Badge";
import Drawer from "./ui/Drawer";
import IpLink from "./ui/IpLink";
import TechniqueBadge from "./TechniqueBadge";
import { ErrorNotice, Skeleton, EmptyState } from "./ui/states";
import { countryFlag, formatDuration, formatTimestamp, networkLabel } from "../lib/format";
import { describeCommand, startSession, summariseSession } from "../lib/explain";

/** Classifies an event so the timeline can show what kind of step it was. */
function describe(ev) {
  if (ev.command) return { kind: "command", label: "Command", text: ev.command };
  if (ev.username || ev.password) {
    return {
      kind: "login",
      label: "Login",
      text: `${ev.username || "∅"} / ${ev.password || "∅"}`,
    };
  }
  return { kind: "connect", label: "Connect", text: "session opened" };
}

const KIND_TONE = { command: "accent", login: "danger", connect: "muted" };

/**
 * Full timeline for one session: connect, credentials tried, commands run —
 * in order, with the MITRE techniques each command matched. Above each command
 * is one line on what it does, and at the top a sentence or two on the whole
 * session, for readers who do not read shell.
 */
const SessionDrawer = ({ data, loading, error, onClose, mitreById = {} }) => {
  const session = data?.session || {};
  const events = useMemo(() => data?.events || [], [data]);
  const summary = useMemo(() => summariseSession(events), [events]);
  // In order, because a later command may run what an earlier one fetched.
  const notes = useMemo(() => {
    const story = startSession();
    return events.map((ev) => (ev.command ? describeCommand(ev.command, story) : null));
  }, [events]);

  const facts = [
    ["Events", session.events ?? events.length],
    ["Duration", formatDuration(session.duration_ms)],
    ["Started", formatTimestamp(session.started_at)],
  ];

  return (
    <Drawer
      label="Session timeline"
      closeLabel="Close session timeline"
      onClose={onClose}
      header={
        <>
          <div className="mt-1 flex items-center gap-2 text-lg font-semibold text-fg">
            <span aria-hidden="true">{countryFlag(session.country_iso)}</span>
            {session.src_ip ? <IpLink ip={session.src_ip} /> : <span className="font-mono text-info">—</span>}
          </div>
          <div className="mt-0.5 text-sm text-fg-muted truncate">
            {[session.city, networkLabel(session)].filter(Boolean).join(" · ")}
          </div>
          {session.session_id && (
            <div className="mt-1 font-mono text-xs text-fg-subtle truncate">{session.session_id}</div>
          )}
        </>
      }
      facts={
        !loading &&
        events.length > 0 && (
          <dl className="grid grid-cols-3 divide-x divide-line border-b border-line">
            {facts.map(([label, value]) => (
              <div key={label} className="px-5 py-3">
                <dt className="text-xs text-fg-subtle">{label}</dt>
                <dd className="mt-0.5 text-sm text-fg tabular-nums break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )
      }
    >
      {error ? (
        <ErrorNotice>Failed to load session: {error}</ErrorNotice>
      ) : loading ? (
        <Skeleton rows={8} />
      ) : events.length === 0 ? (
        <EmptyState title="No events in this session." />
      ) : (
        <>
          {summary && <p className="mb-5 text-sm text-fg">{summary}</p>}
          <ol className="relative ml-1.5 space-y-4 border-l border-line">
            {events.map((ev, idx) => {
              const { kind, label, text } = describe(ev);
              return (
                <li key={`${ev.timestamp}-${idx}`} className="relative pl-5">
                  <span
                    className={`absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full ring-4 ring-surface ${
                      kind === "command" ? "bg-accent" : kind === "login" ? "bg-danger" : "bg-fg-subtle"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={KIND_TONE[kind]}>{label}</Badge>
                    <time className="text-xs text-fg-subtle tabular-nums">{formatTimestamp(ev.timestamp)}</time>
                  </div>
                  {notes[idx] && <p className="mt-1.5 text-sm text-fg-muted">{notes[idx]}</p>}
                  <div
                    className={`mt-1.5 text-sm break-words whitespace-pre-wrap ${
                      kind === "connect" ? "text-fg-subtle" : "font-mono text-fg"
                    }`}
                  >
                    {text}
                  </div>
                  {ev.tags?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {ev.tags.map((id) => (
                        <TechniqueBadge key={id} id={id} technique={mitreById[id]} />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}

      {session.truncated && (
        <p className="mt-5 text-xs text-warn">
          Timeline truncated. This session has more events than can be shown.
        </p>
      )}
    </Drawer>
  );
};

export default memo(SessionDrawer);
