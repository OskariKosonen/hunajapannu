import { QUESTIONS } from "./answers";

/**
 * The site's pages, and where every address it has ever had now leads.
 *
 * A page is a question a visitor would ask. `label` is what the header calls
 * it, `question` is what the page opens with. The front page and Try it are
 * pages without a place in the header; Try it lights up the page it belongs to.
 */
export const PAGES = [
  { id: "overview", label: "Front page", question: "What does a break-in look like?" },
  { id: "who", label: "Who attacks", question: QUESTIONS.who, nav: true },
  { id: "guess", label: "What they try", question: QUESTIONS.guess, nav: true },
  { id: "inside", label: "What they do", question: QUESTIONS.inside, nav: true },
  { id: "left", label: "What they leave", question: QUESTIONS.left, nav: true },
  { id: "running", label: "How it runs", question: QUESTIONS.running, nav: true },
  { id: "try", label: "Try it", question: "What is it like to break in?", under: "inside" },
];

export const NAV_PAGES = PAGES.filter((p) => p.nav);

const BY_ID = Object.fromEntries(PAGES.map((p) => [p.id, p]));

export const pageById = (id) => BY_ID[id] ?? BY_ID.overview;

/** The question to read after this one. The last leads back to the first. */
export function nextPage(id) {
  const at = NAV_PAGES.findIndex((p) => p.id === (pageById(id).under ?? id));
  return NAV_PAGES[(at + 1) % NAV_PAGES.length];
}

/**
 * Names earlier versions of the site gave its views. Links to them are out
 * there, so each still opens the same content: a page, the part of it, and
 * for the event feed the state it used to be in.
 */
const ALIASES = {
  home: { view: "overview" },
  activity: { view: "overview", anchor: "now", params: { feed: "all" } },
  history: { view: "running", anchor: "year" },
  commands: { view: "inside" },
  credentials: { view: "guess" },
  malware: { view: "left" },
  origins: { view: "who" },
  botnet: { view: "who", anchor: "peers" },
  status: { view: "running", anchor: "now" },
  about: { view: "running" },
  data: { view: "running", anchor: "data" },
};

/** What ?view= asks for. Anything unknown is the front page. */
export function resolveView(raw) {
  const alias = Object.prototype.hasOwnProperty.call(ALIASES, raw ?? "") ? ALIASES[raw] : null;
  if (alias) return { anchor: null, params: null, ...alias };
  return { view: pageById(raw).id, anchor: null, params: null };
}

/**
 * Filters that mean something on one page only. Leaving the page leaves them
 * behind; the pick, which means the same everywhere, comes along.
 */
const PAGE_PARAMS = [
  "ip", "session", "feed", "kind", "cmd", "tag", "cred", "file", "origins", "asn", "country", "check", "days", "figure", "day",
  "verdict", "lifetime",
];

/**
 * Where a filter does its work, on pages where that is far down. A link that
 * has the filter and names no part of the page lands there, and not above it:
 * links from before the pages had parts are like that.
 */
const FILTER_ANCHORS = {
  who: { check: "check", asn: "networks", country: "networks", origins: "networks" },
  guess: { cred: "pairs" },
  inside: { cmd: "commands", tag: "commands" },
  left: { file: "files" },
};

export const filterAnchor = (id, params) =>
  Object.entries(FILTER_ANCHORS[id] ?? {}).find(([key]) => params.get(key))?.[1] ?? "";

/**
 * The query parameters that open a page, for goTo() and hrefFor().
 * @param {string} id      A page id, or an old view name.
 * @param {object} [extra] Filters to open it with, e.g. { tag: "T1105" }.
 */
export function pageParams(id, extra = {}) {
  const { view, params } = resolveView(id);
  return {
    // First, so that it comes first in the address too.
    view: view === "overview" ? null : view,
    ...Object.fromEntries(PAGE_PARAMS.map((k) => [k, null])),
    ...params,
    ...extra,
  };
}

/** The query parameters that open an attacker's page, on one visit if named. */
export const attackerParams = ({ ip = null, session = null }) => ({ ...pageParams("overview"), ip, session });
