import { memo, Suspense, useState } from "react";
import { lazyPart } from "../lib/lazyView";
import PageHeading from "../components/ui/PageHeading";
import Parts from "../components/ui/Parts";
import Section from "../components/ui/Section";
import { ErrorNotice } from "../components/ui/states";
import BotnetPeers from "../components/BotnetPeers";
import IpCheck from "../components/IpCheck";
import Origins from "../components/Origins";
import SshClients from "../components/SshClients";
import MapKey from "../components/figures/MapKey";
import NetworkStrip from "../components/figures/NetworkStrip";
import ErrorBoundary from "../components/common/ErrorBoundary";
import { useApi, useDebounced, buildUrl } from "../hooks/useApi";
import { useAnswers } from "../hooks/useAnswers";
import { usePick, usePickFact } from "../hooks/usePick";
import { useTitleDetail, searchTitle } from "../hooks/useTitle";
import { useUrlState } from "../hooks/useUrlState";
import { API, PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "../lib/api";
import { countryHeading } from "../lib/answers";
import { coverageNote, originFact, peersFact, shareOf } from "../lib/origins";
import { pageById } from "../lib/pages";

/**
 * Who is attacking: a few networks, from everywhere, with the same few tools,
 * and one botnet. Then the way to ask about a single address.
 *
 * A country or a network that is followed is honey in the map, the strip and
 * the tables at once, and the bar at the bottom says what is known about it.
 */

// The outlines are 26 kB compressed and only this page draws them.
const WorldMap = lazyPart(() => import("../components/figures/WorldMap"));
const mapSpace = (
  <div aria-hidden="true">
    <div className="aspect-[1000/432]" />
    <div className="h-[60px]" />
  </div>
);

/** The followed network's row: out of what is loaded, or else asked for by its number. */
function useFollowedNetwork(strip, networks) {
  const { pick } = usePick();
  const asn = pick?.kind === "asn" ? pick.value : null;
  const find = (rows) => rows.find((r) => Number(r.asn) === asn);
  const known = asn && (find(strip.rows) ?? find(networks.rows));
  // Not before the strip is here, which has the ones most often followed.
  const ask = asn && !known && strip.raw;
  const askedApi = useApi(ask ? buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.ASN, search: String(asn) }) : null);
  return known || (asn && find(askedApi.rows)) || null;
}

const WhoPage = () => {
  const [view, setView] = useUrlState("origins", "countries");
  const [search, setSearch] = useUrlState("asn");
  const [countrySearch, setCountrySearch] = useUrlState("country");
  const [checked, setChecked] = useUrlState("check");
  const searched = useDebounced(search, SEARCH_DEBOUNCE_MS);
  useTitleDetail(view === "asn" ? (searched ? searchTitle(searched, "Networks") : "Networks") : "");

  const answers = useAnswers(["who"]);
  const summaryApi = useApi(API.SUMMARY);
  const concentrationApi = useApi(API.CONCENTRATION);
  const stripApi = useApi(buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.STRIP }));
  const countriesApi = useApi(buildUrl(API.TOP_COUNTRIES, { limit: PAGE_SIZE.COUNTRIES }));
  const networksApi = useApi(buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.ASN, search: searched }));
  const clientsApi = useApi(API.CLIENTS);
  const peersApi = useApi(buildUrl(API.PEERS, { limit: 100 }));

  const total = summaryApi.raw?.lifetimeEvents;
  const followed = useFollowedNetwork(stripApi, networksApi);
  // One that is too small to be in the strip gets a mark after the ones that are.
  const stripRows = followed && stripApi.raw && !stripApi.rows.some((r) => r.asn === followed.asn) ? [...stripApi.rows, followed] : stripApi.rows;

  const { pick } = usePick();
  const countries = countriesApi.rows;
  const country = pick?.kind === "cc" ? countries.find((c) => c.country_iso === pick.value) : null;
  // In one go once both have answered, or the bar grows twice.
  const answered = !(countriesApi.loading && !countriesApi.raw) && !(peersApi.loading && !peersApi.raw);
  const inCountry =
    country
      ? originFact(country, shareOf(country.total, total))
      : pick?.kind === "cc" && countriesApi.raw
        ? "No events from there."
        : "";
  // After the strip has said what the network sent, or the bar has it backwards.
  const ready = pick && answered && (pick.kind !== "asn" || followed);
  usePickFact("who", ready ? [inCountry, peersFact(peersApi.rows, pick.kind, pick.value)].filter(Boolean).join(" ") : "");

  // A link to one network finds one row where there might have been fifty. What
  // comes after the table waits for it, rather than being pulled up the screen.
  const [landed] = useState(() => view === "asn" && Boolean(search) && !networksApi.raw);
  const waiting = landed && !networksApi.raw && !networksApi.error;

  // Half of what is only known once all three are here. Until then a sentence
  // as long as the answer will be, so that the strip stays where it is.
  const waitingForAnswer = answers.who.state === "missing" || [summaryApi, concentrationApi, stripApi].some((api) => api.loading && !api.raw);
  const heading = countryHeading({ countries, summary: summaryApi.raw });
  return (
    <>
      <PageHeading
        question={pageById("who").question}
        answer={waitingForAnswer ? "Every attacker is recorded here." : <Parts parts={answers.who.parts} />}
        minLines={[2, 1]}
      >
        <p className="mt-5 min-h-[7.5em] max-w-[44em] text-lede text-fg-muted min-[380px]:min-h-[6em] sm:min-h-[4.5em] md:min-h-[3em]">{coverageNote(concentrationApi.raw)}</p>
      </PageHeading>
      <ErrorBoundary name="The networks">
        <div className="mt-[clamp(20px,2.6vw,38px)]">
          {stripApi.error && !stripApi.raw ? (
            <ErrorNotice onRetry={stripApi.refetch}>Could not load the networks: {stripApi.error}</ErrorNotice>
          ) : (
            <NetworkStrip concentration={concentrationApi.raw} networks={stripRows} />
          )}
        </div>
      </ErrorBoundary>

      <ErrorBoundary name="The map">
        <Section
          tight
          id="map"
          title={<Parts parts={heading.parts} />}
          minLines={[4, 2]}
          lede={
            <span className="block min-h-[4.5em] md:min-h-[3em]">
              {heading.detail || "The country is where the address is, not who is behind it."}
            </span>
          }
        >
          <div className="mt-[clamp(28px,3vw,44px)]">
            <Suspense fallback={mapSpace}>
              <WorldMap countries={countries} total={total} />
            </Suspense>
            <MapKey countries={countries} />
          </div>
        </Section>
      </ErrorBoundary>

      <ErrorBoundary name="Countries and networks">
        <div id="networks" className={waiting ? "mt-14 min-h-screen" : "mt-14"}>
          <Origins
            view={view}
            onView={setView}
            countriesApi={countriesApi}
            networksApi={networksApi}
            total={total}
            known={concentrationApi.raw?.events}
            followed={followed}
            search={search}
            searched={searched}
            onSearch={setSearch}
            countrySearch={countrySearch}
            onCountrySearch={setCountrySearch}
          />
        </div>
      </ErrorBoundary>

      {!waiting && (
        <>
          <ErrorBoundary name="SSH clients">
            <SshClients api={clientsApi} />
          </ErrorBoundary>
          <ErrorBoundary name="The botnet">
            <BotnetPeers api={peersApi} />
          </ErrorBoundary>
          <ErrorBoundary name="Address check">
            <Section id="check" title="Found an address in your own logs?" lede="See whether it has been here too, and what it did.">
              <IpCheck value={checked} onCheck={setChecked} className="mt-5" />
            </Section>
          </ErrorBoundary>
        </>
      )}
    </>
  );
};

export default memo(WhoPage);
