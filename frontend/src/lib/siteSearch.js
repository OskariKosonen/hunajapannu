import { shortTechniqueName } from "../hooks/useCatalogue";
import { formatSpanOfDays } from "./history";
import { INCIDENTS, KNOWN_GAPS } from "./incidents";
import { countryName } from "./format";
import { parseIp } from "./ip";
import { pickKey } from "./pickKey";
import { pageParams } from "./pages";
import { GITHUB, LINKEDIN } from "./site";
import { techniqueInfo } from "./techniqueNames";

/**
 * What the command palette offers for a query.
 *
 * Every result is a set of query parameters and the part of the page to land
 * on, because every place worth jumping to on this site already has a link.
 *
 * Exports
 *   searchSite(query, { views, techniques })
 *     views       the shell's pages, [{ id, label, question?, Icon? }]
 *     techniques  the catalogue from /mitre
 *     -> [{ id, title, items }], in the order they are shown, none empty. An item is
 *        { id, kind, label, detail?, Icon?, params, anchor?, href? }
 *          kind    "address" | "file" | "network" | "view" | "place" |
 *                  "incident" | "author" | "technique" | "commands" |
 *                  "credentials"
 *          params  for goTo(); anchor is the id of a section, for its hash
 *          href    a link that leaves the site; it wins over params, which lead
 *                  to the page that has the same link
 *   PLACES        the sections and tools it knows, [{ id, view, anchor, label, words, … }].
 *                 Every anchor in it has to exist on its page.
 *   incidentAnchor(incident)   "incident-disk-full", the id of its list entry
 *
 * People type the word they have for a thing, not the one on the page, so each
 * place carries the words it might be looked for by.
 */

export const PLACES = [
  { id: "try", view: "try", label: "Try breaking in yourself", words: "try it simulated shell demo play game terminal sandbox hack login", main: true },
  { id: "password-check", view: "guess", anchor: "check", label: "Password check", words: "password checker test my own leaked pwned breached safe", main: true },
  { id: "ip-check", view: "who", anchor: "check", label: "IP address check", words: "ip check lookup look up my address logs seen", main: true },
  { id: "export", view: "running", anchor: "data", label: "Export the data", words: "export download data ioc iocs indicators csv json txt blocklist firewall feed", main: true },
  { id: "api", view: "running", anchor: "api", label: "Public API", words: "api endpoints endpoint reference curl json developer documentation docs", main: true },
  { id: "incidents", view: "running", anchor: "incidents", label: "Incidents", words: "incidents outages outage broke broken failures failed downtime postmortem mistakes problems gap", main: true },
  { id: "status", view: "running", anchor: "now", label: "Is it working right now?", words: "status system health uptime online down working monitoring temperature cpu disk", main: true },
  { id: "pipeline", view: "running", anchor: "pipeline", label: "How the pipeline works", words: "architecture pipeline stack built raspberry pi cowrie forwarder postgresql postgres express react nginx cloudflare diagram" },
  { id: "changes", view: "running", anchor: "changes", label: "How changes get out", words: "deploy deployment ci cd github actions tests testing rollback migrations backup backups watchdog alerts alerting monitoring security hardening" },
  { id: "history", view: "running", anchor: "year", label: "Every day since the start", words: "history year daily days chart graph timeline calendar" },
  { id: "live", view: "overview", anchor: "now", params: { feed: "all" }, label: "The latest events", words: "live activity latest recent events feed log now today" },
  { id: "map", view: "who", anchor: "map", label: "Map and countries", words: "map world countries country origins geography location" },
  { id: "networks", view: "who", anchor: "networks", params: { origins: "asn" }, label: "Networks", words: "networks asn as provider hosting isp cloud organisation" },
  { id: "peers", view: "who", anchor: "peers", label: "Botnet peers", words: "botnet peers panchan p2p worm infected machines" },
  { id: "clients", view: "who", anchor: "tools", label: "Attack tools", words: "ssh client clients hassh fingerprint tools software banner libssh go putty" },
  { id: "pairs", view: "guess", anchor: "pairs", label: "Usernames and passwords", words: "credentials passwords usernames logins pairs brute force" },
  { id: "commands", view: "inside", anchor: "commands", label: "Commands", words: "commands shell typed ran" },
  { id: "techniques", view: "inside", anchor: "techniques", label: "Attack techniques", words: "mitre att&ck attack techniques tactics ttp" },
  { id: "probes", view: "inside", anchor: "probes", label: "Checks for a honeypot", words: "honeypot checks probes detection detect fake" },
  { id: "relay", view: "inside", anchor: "relay", label: "Relay attempts", words: "relay tunnel tunnels proxy spam email smtp forwarding" },
  { id: "files", view: "left", anchor: "files", label: "Captured files", words: "malware files virus viruses virustotal samples payloads hashes sha256 trojan" },
  { id: "servers", view: "left", anchor: "servers", label: "Download servers", words: "download servers hosts payload urls c2 infrastructure" },
];

const AUTHOR = [
  { id: "author", kind: "author", label: "Oskari Kosonen", detail: "Built and runs this site", words: "oskari kosonen author owner about who made cv hire me portfolio", anchor: null, main: true },
  { id: "linkedin", kind: "author", label: "LinkedIn", detail: "Contact Oskari Kosonen", words: "linkedin contact email mail message reach hire job oskari kosonen security report", href: LINKEDIN },
  { id: "github", kind: "author", label: "Source code on GitHub", detail: "OskariKosonen/hunajapannu", words: "github source code repository repo git open source oskari", href: GITHUB },
];

const PAGE_WORDS = {
  overview: "home front page start overview featured replay session",
  who: "origins attackers addresses ips",
  guess: "credentials",
  inside: "commands",
  left: "malware",
  running: "about project built data history status",
};


// Every country there is a name for, worked out the first time it is needed.
let named;
const countries = () => {
  if (named) return named;
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  named = [...letters].flatMap((a) => [...letters].map((b) => ({ iso: a + b, name: countryName(a + b) })))
    // An unknown code comes back as itself, and a retired one ("DD") as what
    // it became, which is in the list already.
    .filter((c) => c.name.length > 2 && !/^(?:EU|EZ|UN|QO|X[A-J]|ZZ)$/.test(c.iso) && new Intl.Locale(`und-${c.iso}`).maximize().region === c.iso);
  return named;
};

export const incidentAnchor = (incident) => `incident-${incident.id}`;

// Shorter names people use for a network than the registry does. The search
// matches part of the registered name.
const NETWORK_WORDS = {
  aws: "amazon", ec2: "amazon", azure: "microsoft", gcp: "google", "google cloud": "google", linode: "akamai",
  "digital ocean": "digitalocean", "oracle cloud": "oracle", "china telecom": "chinanet",
};
const PROVIDERS =
  /^(?:digitalocean|google|amazon|microsoft|ovh|hetzner|contabo|linode|akamai|vultr|oracle|alibaba|aliyun|tencent|huawei|cloudflare|leaseweb|chinanet|chinamobile|unicom|comcast|verizon|telia|elisa|dna oyj|ucloud|byteplus)\b/;
const NETWORK_LIKE = /\b(?:telecom|hosting|datacenter|data center|broadband|isp)\b|(?:-asn?|\bllc|\bltd|\bgmbh|\bb\.v\.)$/;

/** What to search the networks for, and whether that is surely what was meant. */
function networkQuery(q) {
  const as = q.match(/^asn?\s*(\d{1,10})$/);
  if (as) return { text: as[1], sure: true };
  const known = NETWORK_WORDS[q];
  return { text: known ?? null, sure: Boolean(known) || PROVIDERS.test(q) || NETWORK_LIKE.test(q) };
}

/** 0 when the label starts with the text, 1 when a word in it does, 2 anywhere, -1 not at all. */
function rank(label, q) {
  const l = label.toLowerCase();
  if (l.startsWith(q)) return 0;
  const at = l.indexOf(q);
  if (at === -1) return -1;
  if (/[\s/(]/.test(l[at - 1])) return 1;
  // "ls" is a command, not a piece of "tools".
  return q.length < 3 ? -1 : 2;
}

const best = (ranks) => Math.min(...ranks.map((r) => (r < 0 ? 9 : r)));

const matching = (rows, q, rankOf) =>
  rows
    .map((row) => ({ row, r: rankOf(row, q) }))
    .filter(({ r }) => r < 9)
    .sort((a, b) => a.r - b.r)
    .map(({ row }) => row);

const SMALL_WORDS = new Set(["a", "an", "the", "is", "are", "it", "to", "of", "for", "how", "what", "do", "does", "they", "i", "can", "this", "in"]);
const wordsOf = (text) => text.toLowerCase().split(/[^\p{L}\p{N}&+.]+/u).filter(Boolean);

/**
 * Every word typed begins a word of the label or of the synonyms: "check my
 * pass" finds the password check. Beginnings only, or "ls" would find "tools".
 */
function wordRank(label, synonyms, q) {
  const typed = wordsOf(q);
  const asked = typed.filter((w) => !SMALL_WORDS.has(w));
  const needed = asked.length ? asked : typed;
  if (!needed.length || needed.every((w) => w.length < 2)) return 9;
  const own = wordsOf(label);
  const all = [...own, ...wordsOf(synonyms ?? "")];
  if (!needed.every((w) => all.some((a) => a.startsWith(w)))) return 9;
  return needed.every((w) => own.some((a) => a.startsWith(w))) ? 1 : needed.every((w) => all.includes(w)) ? 3 : 4;
}

export function searchSite(query, { views, techniques }) {
  const text = query.trim();
  const q = text.toLowerCase();

  const target = (id, extra) => ({ ...pageParams("overview"), view: id === "overview" ? null : id, ...extra });

  const viewItems = (
    q ? matching(views, q, (v) => Math.min(best([rank(v.label, q)]), wordRank(v.label, `${v.question ?? ""} ${PAGE_WORDS[v.id] ?? ""}`, q))) : views
  ).map((v) => ({
    id: `view-${v.id}`,
    kind: "view",
    label: v.label,
    ...(v.question && v.question !== v.label && { detail: v.question }),
    Icon: v.Icon,
    params: target(v.id),
  }));

  const labelRank = (p) => Math.min(best([rank(p.label, q)].map((r) => (r === 2 ? -1 : r))), wordRank(p.label, p.words, q));
  const places = [...PLACES, ...AUTHOR.map((a) => ({ view: "running", ...a }))];
  const shown = q ? matching(places, q, labelRank) : places.filter((p) => p.main);
  const placeItems = shown.map((p) => ({
    id: `place-${p.id}`,
    kind: p.kind ?? "place",
    label: p.label,
    ...(p.detail && { detail: p.detail }),
    params: target(p.view, p.params),
    ...(p.anchor && { anchor: p.anchor }),
    ...(p.href && { href: p.href }),
  }));

  // One by one only when they are asked for: seven titles would bury the rest.
  const all = [...INCIDENTS, ...KNOWN_GAPS];
  const listed = /^(?:incidents?|outages?)$/.test(q)
    ? all
    : q.length < 3 ? [] : matching(all, q, (i) => Math.min(best([rank(i.title, q)].map((r) => (r === 2 ? -1 : r))), wordRank(i.title, "", q)));
  const incidentItems = listed.map((i) => ({
    id: `incident-${i.id}`,
    kind: "incident",
    label: i.title,
    detail: formatSpanOfDays(i.from, i.to),
    params: target("running"),
    anchor: incidentAnchor(i),
  }));

  // Plain name first, but found by the official one, the code and the tools too.
  const namesOf = (t) => [t.id, techniqueInfo(t.id, t).name, shortTechniqueName(t.name)];
  const nameRank = (t) => best(namesOf(t).map((name) => rank(name, q)));
  const techniqueItems = (q ? matching(techniques, q, (t) => Math.min(nameRank(t), best([rank(t.description || "", q)]))) : techniques).map((t) => ({
    id: `technique-${t.id}`,
    kind: "technique",
    label: techniqueInfo(t.id, t).name,
    detail: t.id,
    params: target("inside", { tag: t.id }),
    anchor: "commands",
  }));

  const ip = parseIp(text);
  const addressItems = ip
    ? // The profile opens over whatever is on screen, so the view stays.
      [{ id: "address", kind: "address", label: ip, detail: "Open its profile", params: { ip, session: null } }]
    : [];

  // Files are known by SHA-256. A beginning of one is enough, as long as it
  // cannot be a word: "deadbeef" and "facade" are hexadecimal too.
  const isHash = /^[0-9a-f]{64}$/.test(q);
  const partOfHash = /^(?=.*\d)[0-9a-f]{8,63}$/.test(q) && !/^\d+$/.test(q);
  const fileItem = { id: "search-files", kind: "file", label: q, detail: isHash ? "Find this file" : "Search files", params: target("left", { file: q }), anchor: "files" };

  // Both open what they name, followed: a country on the map, a file name on
  // the servers that hand it out.
  const countryItems = (q.length < 3 ? [] : matching(countries(), q, (c) => best([rank(c.name, q) === 0 ? 0 : -1])))
    .slice(0, 3)
    .map((c) => ({ id: `country-${c.iso}`, kind: "country", label: c.name, detail: "Country", params: target("who", { pick: pickKey("cc", c.iso) }), anchor: "map" }));
  const payloadItems = /^[\w-]+(?:\.[\w-]+)*\.(?:sh|py|pl|elf|bin|exe|ps1|php|txt|x86(?:_64)?|arm\d*l?|aarch64|mips(?:el)?|i[56]86|tar|t?gz)$/i.test(text)
    ? [{ id: "payload", kind: "file", label: text, detail: "Servers with a file of this name", params: target("left", { pick: pickKey("name", text) }), anchor: "servers" }]
    : [];

  const network = networkQuery(q);
  const networkItem = {
    id: "search-networks", kind: "network", label: text, detail: "Search networks",
    params: target("who", { origins: "asn", asn: network.text ?? text }), anchor: "networks",
  };
  // A command or a password can be anything. A network's name has letters or
  // digits, and nothing a shell would care about.
  const couldBeNetwork = /^[\p{L}\p{N}][\p{L}\p{N}\s.,&'-]{2,60}$/u.test(text) && !/\s-/.test(text) && !ip && !isHash;
  const searchItems = text
    ? [
        ...payloadItems,
        ...countryItems,
        ...(network.sure ? [networkItem] : []),
        { id: "search-commands", kind: "commands", label: text, detail: "Search commands", params: target("inside", { cmd: text }), anchor: "commands" },
        { id: "search-credentials", kind: "credentials", label: text, detail: "Search credentials", params: target("guess", { cred: text }), anchor: "pairs" },
        ...(!network.sure && couldBeNetwork ? [networkItem] : []),
        ...(partOfHash ? [fileItem] : []),
      ]
    : [];

  const group = (id, title, items) => ({ id, title, items });
  const byTechnique = group("techniques", "Commands by what they do", techniqueItems);
  const search = group("search", "Search the data", searchItems);
  const pages = group("views", "Go to", viewItems);
  const onPages = group("places", "On this site", placeItems);
  const incidents = group("incidents", "Incidents", incidentItems);
  // "T1105" means the technique. "wget" only appears in one's description, and
  // whoever typed it wants the commands, so that comes first and takes Enter.
  const named = !q || techniques.some((t) => nameRank(t) < 9);
  // A tool called what was typed comes before a page that merely has the word.
  const closer = q && shown.length > 0 && labelRank(shown[0]) < Math.min(...views.map((v) => Math.min(best([rank(v.label, q)]), wordRank(v.label, "", q))), 9);

  return [
    group("address", "Address", addressItems),
    group("file", "File", isHash ? [fileItem] : []),
    ...(network.sure ? [search] : []),
    ...(closer ? [onPages, incidents, pages] : [pages, onPages, incidents]),
    ...(named ? [byTechnique] : []),
    ...(network.sure ? [] : [search]),
    ...(named ? [] : [byTechnique]),
  ].filter((g) => g.items.length > 0);
}
