import { memo } from "react";
import CredentialsTable from "../components/CredentialsTable";
import PasswordCheck from "../components/PasswordCheck";
import ErrorBoundary from "../components/common/ErrorBoundary";
import LengthBars from "../components/figures/LengthBars";
import PairCloud from "../components/figures/PairCloud";
import PasswordKinds from "../components/figures/PasswordKinds";
import RankBars from "../components/figures/RankBars";
import PageHeading from "../components/ui/PageHeading";
import PageLink from "../components/ui/PageLink";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import { ErrorNotice, Skeleton } from "../components/ui/states";
import { useApi, useMediaQuery, buildUrl } from "../hooks/useApi";
import { usePick } from "../hooks/usePick";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE } from "../lib/api";
import { guessAnswer, lengthHeading, pairHeading, usernameHeading } from "../lib/answers";
import { formatNumber } from "../lib/format";
import { pageById } from "../lib/pages";
import { plural } from "../lib/parts";
import { PASSWORD_KINDS, medianLength } from "../lib/passwords";

/**
 * What they try first: the logins themselves, as they are typed; the reader's
 * own turn; what the guesses are made of; and all of them, to search.
 */

const LONG = 12;

/** "Half of all guesses are 8 characters or shorter, and 6.4% are 12 or longer." */
const lengthsInWords = ({ lengths = [], attempts } = {}) => {
  const median = attempts ? medianLength(lengths, attempts) : null;
  if (median == null) return "";
  const long = lengths.filter((l) => l.length >= LONG).reduce((s, l) => s + l.attempts, 0) / attempts;
  const rest = `${(long * 100).toFixed(1)}% are ${LONG} or longer.`;
  // 20 stands for everything from there up, so nothing is known to be shorter.
  return median >= 20 ? rest : `Half of all guesses are ${plural(median, "character")} or shorter, and ${rest}`;
};

const GuessPage = () => {
  const anatomyApi = useApi(API.CREDS_ANATOMY);
  const anatomy = anatomyApi.raw;
  const topApi = useApi(buildUrl(API.CREDENTIALS, { limit: PAGE_SIZE.CREDS }));
  const { pick } = usePick();
  const [asked] = useUrlState("kind", "same");
  const kind = PASSWORD_KINDS.some((k) => k.id === asked) ? asked : "same";
  // As many as fit the first screen or so of either.
  const pairs = useMediaQuery("(max-width: 767px)") ? 26 : 52;

  const answer = guessAnswer(anatomy);
  const pairAnswer = pairHeading(topApi.raw);
  const lengthAnswer = lengthHeading(anatomy);
  const usernameAnswer = usernameHeading(anatomy);
  const failed = anatomyApi.error && !anatomy && (
    <ErrorNotice onRetry={anatomyApi.refetch} className="mt-7">
      Could not load this: {anatomyApi.error}
    </ErrorNotice>
  );

  return (
    <>
      <PageHeading
        question={pageById("guess").question}
        answer={<Parts parts={answer.parts} filter={(f) => ({ set: { kind: f.value, pick: null }, active: kind === f.value && pick?.kind !== "cred" })} />}
        minLines={[3, 2]}
      >
        <p className="mt-5 min-h-[3em] max-w-[40em] text-lede text-fg-muted md:min-h-[1.5em]">{answer.detail}</p>
      </PageHeading>

      <div className="mt-[clamp(24px,3vw,40px)]">
        <ErrorBoundary name="The most common logins">
          <PairCloud
            count={pairs}
            limit={PAGE_SIZE.CREDS}
            kind={kind}
            className="min-h-[26rem] text-[clamp(16px,1.6vw,22px)]"
          />
        </ErrorBoundary>
        <div className="mt-4">
          <ErrorBoundary name="What passwords are made of">
            {failed || <PasswordKinds anatomy={anatomy} active={pick?.kind === "cred" ? "" : kind} />}
          </ErrorBoundary>
        </div>
      </div>

      <Section
        id="check"
        title="Have they tried your password?"
        lede={
          <span className="block min-h-[4.5em] md:min-h-[3em]">
            Type one and see how often it has been guessed here
            {anatomy?.passwords ? `, out of ${plural(anatomy.passwords, "different password")}` : ""}.
          </span>
        }
      >
        <ErrorBoundary name="Password check">
          <PasswordCheck endpoint={API.PASSWORD_RANGE} className="mt-9" />
        </ErrorBoundary>
      </Section>

      <div className="grid grid-cols-1 gap-x-[clamp(48px,7vw,112px)] md:grid-cols-2">
        <Section id="lengths" title={lengthAnswer.text} minLines={[3, 2]} lede={<span className="block min-h-[3em]">{lengthsInWords(anatomy ?? undefined)}</span>}>
          <div className="mt-8">{failed || <LengthBars lengths={anatomy?.lengths} attempts={anatomy?.attempts} />}</div>
        </Section>
        <Section
          id="usernames"
          title={usernameAnswer.text}
          minLines={[2, 2]}
          lede={
            <span className="block min-h-[3em]">
              {anatomy?.usernames ? `The most common of ${plural(anatomy.usernames, "username")}, by their share of all guesses.` : ""}
            </span>
          }
        >
          {anatomy ? (
            <RankBars
              label="Usernames tried most"
              className="mt-6"
              rows={(anatomy.topUsernames ?? []).map((u, i) => ({
                key: u.username,
                name: (
                  <PageLink to="guess" params={{ cred: u.username }} hash="pairs" className="mono -my-1.5 inline-block py-1.5">
                    {u.username || "(none)"}
                  </PageLink>
                ),
                value: u.total,
                figure: <span title={`${formatNumber(u.total)} guesses`}>{((u.total / anatomy.attempts) * 100).toFixed(1)}%</span>,
                lit: i === 0,
              }))}
            />
          ) : (
            failed || <Skeleton rows={6} rowClassName="h-[60px]" className="mt-6" />
          )}
        </Section>
      </div>

      <Section id="pairs" title={<Parts parts={pairAnswer.parts} />} lede={<span className="block min-h-[4.5em] md:min-h-[3em]">{pairAnswer.detail}</span>} minLines={[3, 2]}>
        <ErrorBoundary name="The logins">
          <CredentialsTable shownAbove={pairs} />
        </ErrorBoundary>
      </Section>
    </>
  );
};

export default memo(GuessPage);
