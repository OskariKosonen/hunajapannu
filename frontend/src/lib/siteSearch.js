import { shortTechniqueName } from "../hooks/useCatalogue";
import { parseIp } from "./ip";

/**
 * What the command palette offers for a query.
 *
 * Every result is a set of query parameters, because every place worth
 * jumping to on this site already has a link. The palette knows nothing about
 * the views themselves: they come from the shell's own list, so a view added
 * there can be found here.
 */

// Leaving a view leaves its drawers and its filter behind as well.
const CLEAN = { ip: null, session: null, cmd: null, cred: null, tag: null };

const viewTarget = (id) => ({ view: id === "overview" ? null : id, ...CLEAN });

/** 0 when the label starts with the text, 1 when a word in it does, 2 anywhere, -1 not at all. */
function rank(label, q) {
  const l = label.toLowerCase();
  if (l.startsWith(q)) return 0;
  const at = l.indexOf(q);
  if (at === -1) return -1;
  return /[\s/(]/.test(l[at - 1]) ? 1 : 2;
}

const matching = (rows, q, textsOf) =>
  rows
    .map((row) => ({ row, r: Math.min(...textsOf(row).map((t) => rank(t || "", q)).map((r) => (r < 0 ? 9 : r))) }))
    .filter(({ r }) => r < 9)
    .sort((a, b) => a.r - b.r)
    .map(({ row }) => row);

/**
 * @param {string} query
 * @param {{ views: Array<{id, label, Icon}>, techniques: Array<{id, name, description}> }} site
 * @returns {Array<{ id, title, items: Array<{ id, kind, label, detail?, Icon?, params }> }>}
 *   Groups in the order they are shown, none of them empty.
 */
export function searchSite(query, { views, techniques }) {
  const text = query.trim();
  const q = text.toLowerCase();

  const viewItems = (q ? matching(views, q, (v) => [v.label]) : views).map((v) => ({
    id: `view-${v.id}`,
    kind: "view",
    label: v.label,
    Icon: v.Icon,
    params: viewTarget(v.id),
  }));

  const namesOf = (t) => [t.id, shortTechniqueName(t.name)];
  const techniqueItems = (q ? matching(techniques, q, (t) => [...namesOf(t), t.description]) : techniques).map(
    (t) => ({
      id: `technique-${t.id}`,
      kind: "technique",
      label: shortTechniqueName(t.name),
      detail: t.id,
      params: { ...viewTarget("commands"), tag: t.id },
    })
  );

  const ip = parseIp(text);
  const addressItems = ip
    ? // The profile opens over whatever is on screen, so the view stays.
      [{ id: "address", kind: "address", label: ip, detail: "Open its profile", params: { ip, session: null } }]
    : [];

  const searchItems = text
    ? [
        { id: "search-commands", kind: "commands", label: text, detail: "Search commands", params: { ...viewTarget("commands"), cmd: text } },
        { id: "search-credentials", kind: "credentials", label: text, detail: "Search credentials", params: { ...viewTarget("credentials"), cred: text } },
      ]
    : [];

  const byTechnique = { id: "techniques", title: "Commands by technique", items: techniqueItems };
  const search = { id: "search", title: "Search for", items: searchItems };
  // "T1105" means the technique. "wget" only appears in one's description, and
  // whoever typed it wants the commands, so that comes first and takes Enter.
  const named = !q || matching(techniques, q, namesOf).length > 0;

  return [
    { id: "address", title: "Address", items: addressItems },
    { id: "views", title: "Go to", items: viewItems },
    ...(named ? [byTechnique, search] : [search, byTechnique]),
  ].filter((g) => g.items.length > 0);
}
