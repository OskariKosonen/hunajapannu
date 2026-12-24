import { memo } from "react";
import CommandsTable from "../components/CommandsTable";
import ProbesTable from "../components/ProbesTable";
import RelayAttempts from "../components/RelayAttempts";
import TechniqueList from "../components/TechniqueList";
import ErrorBoundary from "../components/common/ErrorBoundary";
import CommandStrip from "../components/figures/CommandStrip";
import { buttonClass } from "../components/ui/buttonClass";
import OutLink from "../components/ui/OutLink";
import PageHeading from "../components/ui/PageHeading";
import PageLink from "../components/ui/PageLink";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import { ErrorNotice } from "../components/ui/states";
import { useApi, buildUrl } from "../hooks/useApi";
import { useCatalogue } from "../hooks/useCatalogue";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE } from "../lib/api";
import { commandHeading, insideAnswer, probeHeading, relayHeading, techniqueHeading } from "../lib/answers";
import { formatNumber } from "../lib/format";
import { pageById } from "../lib/pages";
import { techniqueInfo } from "../lib/techniqueNames";

/**
 * What they do once they are in: the commands by what they are for and then
 * one by one, and the two things that are easy to miss in a list of commands,
 * checking for a honeypot and passing traffic through.
 */

const PROBES = 50;

// As insideAnswer counts them: it asks about the machine and does nothing else.
const onlyAsks = (r) => r.tags?.length === 1 && r.tags[0] === "T1082";

const InsidePage = () => {
  const { techniques, byId } = useCatalogue();
  const [tag] = useUrlState("tag", "all");
  const summaryApi = useApi(API.SUMMARY);
  const topApi = useApi(buildUrl(API.COMMANDS, { limit: PAGE_SIZE.ANSWER_COMMANDS }));
  const probesApi = useApi(buildUrl(API.PROBES, { limit: PROBES }));
  const tunnelsApi = useApi(API.TUNNELS);

  const top = topApi.raw;
  const answer = insideAnswer(top);
  const commandAnswer = commandHeading(top, summaryApi.raw);
  const techniqueAnswer = techniqueHeading(top);
  const probeAnswer = probeHeading(probesApi.raw, PROBES);
  const relayAnswer = relayHeading(tunnelsApi.raw);

  // The strip follows the technique chosen, and starts with the answer's own.
  const chosen = tag !== "all" && tag !== "T1082" ? techniqueInfo(tag, byId[tag]) : null;
  const lit = chosen ? (r) => r.tags?.includes(chosen.id) : onlyAsks;
  const runs = topApi.rows.reduce((s, r) => s + Number(r.total), 0);
  const litRuns = topApi.rows.filter(lit).reduce((s, r) => s + Number(r.total), 0);
  const part = Math.round((litRuns / runs) * 100);
  const key = !litRuns
    ? chosen ? `None of them comes under “${chosen.name}”.` : ""
    : `The yellow ones, ${part}% of that, ${chosen ? `come under “${chosen.name}”` : "only ask about the machine"}.`;

  return (
    <>
      <PageHeading
        question={pageById("inside").question}
        answer={<Parts parts={answer.parts} filter={(f) => ({ set: { tag: f.value }, active: tag === f.value })} />}
        minLines={[3, 2]}
      />

      <div className="mt-[clamp(24px,3vw,40px)]">
        <ErrorBoundary name="The most common commands">
          {topApi.error && !top ? (
            <ErrorNotice onRetry={topApi.refetch}>Could not load the commands: {topApi.error}</ErrorNotice>
          ) : (
            <CommandStrip rows={topApi.rows} lit={lit}>
              {runs > 0 && `The ${topApi.rows.length} most common commands, run ${formatNumber(runs)} times. ${key}`}
            </CommandStrip>
          )}
        </ErrorBoundary>
      </div>

      <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
        <PageLink to="try" plain className={buttonClass({ variant: "primary", size: "md" })}>
          Try it yourself
        </PageLink>
        <p className="max-w-[30em] text-fg-muted">
          Type the same commands on a simulated server inside this site, and see after each one how often bots have run it.
        </p>
      </div>

      <Section
        id="techniques"
        title={techniqueAnswer.text}
        minLines={[3, 2]}
        lede={
          <>
            The commands run most, sorted by what they are for. The codes are those of{" "}
            <OutLink href="https://attack.mitre.org/techniques/enterprise/" className="whitespace-nowrap">
              MITRE ATT&amp;CK
            </OutLink>
            , a public catalogue of what attackers do. One command can count under several.
          </>
        }
      >
        <ErrorBoundary name="Techniques">
          {/* Its height from the start: eight rows, or four pairs. */}
          <div className="min-h-[49rem] md:min-h-[28rem]">
            {/* Not before the counts: they decide the order. */}
            {top?.counts && <TechniqueList techniques={techniques} counts={top.counts} active={tag} />}
          </div>
        </ErrorBoundary>
      </Section>

      <Section id="commands" title={commandAnswer.text} lede={<span className="block min-h-[3em] md:min-h-[1.5em]">{commandAnswer.detail}</span>} minLines={[3, 2]}>
        <ErrorBoundary name="Commands">
          <CommandsTable />
        </ErrorBoundary>
      </Section>

      <Section
        id="probes"
        title={probeAnswer.text}
        minLines={[3, 2]}
        lede={`Before bringing anything of its own, a careful attacker makes sure the machine is real. Each check in a command adds to its score, a more telling one by more.${
          probesApi.raw?.threshold ? ` From ${probesApi.raw.threshold} up it is listed here.` : ""
        }`}
      >
        <ErrorBoundary name="Checks for a honeypot">
          <ProbesTable api={probesApi} />
        </ErrorBoundary>
      </Section>

      <Section
        id="relay"
        title={relayAnswer.text}
        minLines={[3, 2]}
        lede={`They ask the server to open a connection to somewhere else, which would then seem to come from here. ${relayAnswer.detail}`}
      >
        <ErrorBoundary name="Relay attempts">
          <RelayAttempts api={tunnelsApi} />
        </ErrorBoundary>
      </Section>
    </>
  );
};

export default memo(InsidePage);
