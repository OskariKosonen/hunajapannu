import { memo, Suspense } from "react";
import PageHeading from "../components/ui/PageHeading";
import Section from "../components/ui/Section";
import PageLink from "../components/ui/PageLink";
import IpLink from "../components/ui/IpLink";
import Parts from "../components/ui/Parts";
import Button from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonClass";
import { ErrorNotice, Skeleton } from "../components/ui/states";
import Byline from "../components/layout/Byline";
import Feed from "../components/Feed";
import Transcript from "../components/figures/Transcript";
import NetworkStrip from "../components/figures/NetworkStrip";
import FileSquares from "../components/figures/FileSquares";
import HourBars from "../components/figures/HourBars";
import PairCloud from "../components/figures/PairCloud";
import CommandRanks from "../components/figures/CommandRanks";
import YearFigure from "../components/figures/YearFigure";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, buildUrl } from "../hooks/useApi";
import { useAnswers } from "../hooks/useAnswers";
import { useNearView } from "../hooks/useNearView";
import { useNow } from "../hooks/useRefresh";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE } from "../lib/api";
import { QUESTIONS, breakInAnswer, soFar } from "../lib/answers";
import { countryFlag, countryInProse, formatNumber, formatRelative } from "../lib/format";
import { eventKind } from "../lib/visits";
import { pageById, pageParams } from "../lib/pages";
import { goTo } from "../lib/nav";
import { lazyPart } from "../lib/lazyView";

/**
 * The front page. Ten seconds: what this is, that it is live, who runs it, and
 * a real attack already going. Then each question the site answers, with its
 * answer and the picture behind it, so that a reader who opens nothing has
 * still had the short version. Last, what is happening right now.
 */

const EventList = lazyPart(() => import("../components/EventList"));

const MORE = "mt-3 inline-flex min-h-11 items-center font-medium";

/** Scale, in one sentence. Two lines tall from the start, three or more on a phone. */
const Lede = ({ summary }) => (
  <p className="min-h-[7.5em] max-w-[40em] text-lede text-fg-muted sm:min-h-[4.5em]">
    It is a honeypot, there to be broken into. {soFar(summary).text}
  </p>
);

/** Proof of life, in words: the newest thing an attacker did. */
const Latest = ({ events }) => {
  const now = useNow(1000);
  const event = events.find((e) => ["login", "command"].includes(eventKind(e))) ?? events[0];
  if (!event) return <p className="min-h-[46px] text-sm sm:min-h-[23px]" />;
  const what = { login: "Last login attempt", command: "Last command" }[eventKind(event)] ?? "Last connection";
  return (
    <p className="min-h-[46px] text-sm text-fg-muted sm:min-h-[23px]">
      {what} <span className="tabular-nums">{formatRelative(event.timestamp, now)}</span>
      {event.country_iso && (
        <>
          , from <span aria-hidden="true">{countryFlag(event.country_iso)}</span> {countryInProse(event.country_iso)}
        </>
      )}
      .{" "}
      <PageLink to="overview" hash="now">
        Live feed
      </PageLink>
      {/* Wide screens have it beside the name. Here it fits on this line. */}
      <PageLink to="running" className="ml-5 md:hidden">
        How it is built
      </PageLink>
    </p>
  );
};

/** The past week's most telling visit, as the API picks it. */
const BreakIn = ({ api }) => {
  const data = api.raw;
  const session = data?.session;
  // A quiet week is a 404 and not a failure: the page goes on without it.
  if (!session && !api.loading) return null;

  const question = pageById("overview").question;
  const heading = (
    <h2 className="mt-0.5 min-h-[6.5em] max-w-[46em] text-[clamp(18px,1.75vw,25px)] font-medium leading-[1.32] tracking-[-0.018em] sm:min-h-[2.7em]">
      <Parts parts={breakInAnswer(data).parts} />
    </h2>
  );

  return (
    <section aria-label="One break-in, step by step" className="mt-[clamp(18px,2.6vw,38px)]">
      {session ? (
        <>
          <Transcript key={session.session_id} id={session.session_id} events={data.events} question={question} heading={heading} autoPlay limit={14} />
          <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-6">
            <PageLink to="try" plain className={buttonClass({ variant: "primary", size: "md", className: "w-full sm:w-auto" })}>
              Try breaking in yourself
            </PageLink>
            <p className="max-w-[34em] text-fg-muted">
              On a simulated server inside this page. After each command you see how often real bots have run it.
            </p>
            <IpLink ip={session.src_ip} session={session.session_id} className="inline-flex min-h-11 items-center sm:ml-auto">
              Who was this?
            </IpLink>
          </div>
        </>
      ) : (
        <>
          <p className="flex min-h-11 items-center text-question font-medium text-honey md:min-h-0">{question}</p>
          {heading}
          <Skeleton rows={12} className="mt-14" />
        </>
      )}
    </section>
  );
};

/** One question of the site on the front page. */
const Answer = ({ id, answer, more, className, children }) => (
  <Section id={`answer-${id}`} question={pageById(id).question} title={<Parts parts={answer.parts} />} className={className}>
    <div className="mt-[clamp(24px,2.6vw,38px)]">{children}</div>
    <PageLink to={id} className={MORE}>
      {more}
    </PageLink>
  </Section>
);

const Files = () => {
  const [ref, near] = useNearView();
  const api = useApi(near ? buildUrl(API.FILES, { limit: PAGE_SIZE.ALL_FILES }) : null);
  return (
    <div ref={ref}>
      {api.error && api.rows.length === 0 ? (
        <ErrorNotice onRetry={api.refetch}>Could not load the files: {api.error}</ErrorNotice>
      ) : (
        <FileSquares files={api.rows} onSelect={(row) => goTo(pageParams("left", { file: row.sha256 }), "files")}>
          Each square is one file, in the month it was caught.
        </FileSquares>
      )}
    </div>
  );
};

const RightNow = ({ api, answer, waiting }) => {
  const trendApi = useApi(API.TRENDS);
  const [feed, setFeed] = useUrlState("feed");
  const open = feed === "all";
  return (
    <Section id="now" question={QUESTIONS.now} title={waiting ? "\u00a0" : answer.text} minLines={[2, 1]}>
      <div className="mt-[clamp(24px,2.6vw,38px)] grid grid-cols-1 gap-x-[clamp(48px,7vw,112px)] gap-y-10 nav:grid-cols-2">
        <div>
          {trendApi.error && trendApi.rows.length === 0 ? (
            <ErrorNotice onRetry={trendApi.refetch}>Could not load the past day: {trendApi.error}</ErrorNotice>
          ) : (
            <HourBars hours={trendApi.rows} />
          )}
        </div>
        <Feed api={api} />
      </div>
      <Button className="mt-8 !whitespace-normal text-left" aria-expanded={open} aria-controls="events" onClick={() => setFeed(open ? "" : "all")}>
        {open ? "Hide the single events" : `Show the latest ${formatNumber(api.rows.length || PAGE_SIZE.EVENTS)} events one by one`}
      </Button>
      <div id="events" className="mt-6">
        {open && (
          <Suspense fallback={<Skeleton rows={25} rowClassName="h-[72px]" />}>
            <EventList api={api} />
          </Suspense>
        )}
      </div>
    </Section>
  );
};

const HomePage = () => {
  const summaryApi = useApi(API.SUMMARY);
  const featuredApi = useApi(API.FEATURED_SESSION);
  const eventsApi = useApi(buildUrl(API.LATEST_EVENTS, { limit: PAGE_SIZE.EVENTS }));
  const concentrationApi = useApi(API.CONCENTRATION);
  const networksApi = useApi(buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.STRIP }));
  const answers = useAnswers();

  return (
    <>
      <PageHeading
        className="!pt-[clamp(16px,2.4vw,36px)]"
        sizeClass="text-[clamp(30px,4.1vw,58px)] leading-[1.08] tracking-[-0.034em]"
        answer="A Raspberry Pi in Finland poses as a badly secured server. This is what breaks in."
      >
        <div className="mt-[clamp(12px,1.6vw,22px)] grid gap-x-[clamp(40px,6vw,96px)] gap-y-1 nav:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Lede summary={summaryApi.raw} />
          <div>
            <Byline
              name={
                <>
                  {/* One line on a phone, where the attack needs the space. */}
                  <span className="max-[420px]:hidden">Built and run by </span>
                  <span className="min-[421px]:hidden">By </span>Oskari Kosonen
                </>
              }
            >
              <PageLink to="running" className="hidden min-h-8 items-center md:inline-flex">
                How it is built
              </PageLink>
            </Byline>
            <Latest events={eventsApi.rows} />
          </div>
        </div>
      </PageHeading>

      <ErrorBoundary name="The break-in">
        <BreakIn api={featuredApi} />
      </ErrorBoundary>

      <ErrorBoundary name="Who is attacking">
        <Answer id="who" answer={answers.who} more="See the map, the networks and the botnet">
          <NetworkStrip concentration={concentrationApi.raw} networks={networksApi.rows} />
        </Answer>
      </ErrorBoundary>

      <div className="grid grid-cols-1 gap-x-[clamp(48px,7vw,112px)] md:grid-cols-2">
        <ErrorBoundary name="What they try">
          <Answer id="guess" answer={answers.guess} more="Check whether bots have tried your password">
            <PairCloud />
          </Answer>
        </ErrorBoundary>
        <ErrorBoundary name="What they do">
          <Answer id="inside" answer={answers.inside} more="See all commands, and the techniques behind them">
            <CommandRanks />
          </Answer>
        </ErrorBoundary>
      </div>

      <ErrorBoundary name="What they leave">
        <Answer id="left" answer={answers.left} more="See the files, and the servers they came from">
          <Files />
        </Answer>
      </ErrorBoundary>

      <ErrorBoundary name="How it runs">
        <Answer id="running" answer={answers.running} more="Read what went wrong, and see how it is built">
          <YearFigure />
        </Answer>
      </ErrorBoundary>

      <ErrorBoundary name="Right now">
        <RightNow api={eventsApi} answer={answers.now} waiting={summaryApi.loading && !summaryApi.raw} />
      </ErrorBoundary>
    </>
  );
};

export default memo(HomePage);
