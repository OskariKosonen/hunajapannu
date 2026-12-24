/**
 * The servers attackers download from, as /payload-hosts lists them.
 *
 * Exports
 *   fileOf(url)              "loader.sh", or null for an address that names a folder
 *   lifetime(host)           { from, to, oneDay, text }, UTC days and "18 Nov to 20 Dec 2026"
 *   timeAxis(hosts)          { at(ts), ticks: [{ at, label }] }, positions in percent
 *   sharedNames(hosts, name) file names on more than one server, the ones that
 *                            always come together as one: { name, others, servers, pick }.
 *                            `name` is one to put first in its group.
 *   atCloudProviders(hosts)  how many are in the network of a large cloud company
 *   matchesPick(host, pick)  whether following the pick lights this server up
 *   pickText(hosts, pick)    what these servers say about the pick, for the follow bar
 */

import { sharedFileNames } from "./answers";
import { formatDay, formatSpanOfDays } from "./history";
import { formatNumber } from "./format";
import { plural } from "./parts";

export const fileOf = (url) => url.replace(/^[a-z]+:\/\/[^/]*/i, "").split(/[?#]/)[0].split("/").pop() || null;

const dayOf = (ts) => String(ts ?? "").slice(0, 10);

export function lifetime(host) {
  const from = dayOf(host.first_seen);
  const to = dayOf(host.last_seen) || from;
  if (!from) return { from, to, oneDay: false, text: "" };
  return { from, to, oneDay: from === to, text: from === to ? formatDay(from) : formatSpanOfDays(from, to) };
}

export function timeAxis(hosts, maxLabels = 5) {
  const spans = hosts.map(lifetime).filter((s) => s.from);
  if (spans.length === 0) return { at: () => 0, ticks: [] };
  const first = spans.reduce((a, s) => (s.from < a ? s.from : a), spans[0].from);
  const last = spans.reduce((a, s) => (s.to > a ? s.to : a), spans[0].to);
  const start = Date.parse(`${first.slice(0, 7)}-01T00:00:00Z`);
  const end = Date.parse(`${last}T00:00:00Z`) + 86_400_000;
  const at = (ts) => Math.min(100, Math.max(0, ((Date.parse(ts) - start) / (end - start)) * 100));

  const months = [];
  for (const d = new Date(start); d.getTime() < end; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(new Date(d));
  // Steps that divide twelve, counted back from the newest month.
  const step = [1, 2, 3, 4, 6, 12].find((s) => months.length / s <= maxLabels) ?? 12;
  const ticks = months
    .filter((_, i) => (months.length - 1 - i) % step === 0)
    .map((d) => ({
      at: at(d.toISOString()),
      label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
    }));
  return { at, ticks };
}

export function sharedNames(hosts, first) {
  const groups = new Map();
  for (const shared of sharedFileNames({ rows: hosts })) {
    const on = hosts.filter((h) => h.urls.some((u) => fileOf(u) === shared.name)).map((h) => h.host).join(" ");
    groups.set(on, [...(groups.get(on) ?? []), shared]);
  }
  return [...groups.values()].map((group) => {
    // Of a folder and a script in it, the script says more.
    const lead = group.find((s) => s.name === first) ?? group.find((s) => s.name.includes(".")) ?? group[0];
    return { ...lead, others: group.length - 1 };
  });
}

// Named, because the registry does not say which networks rent out machines.
const CLOUD = /google|amazon|aws|azure|microsoft|digitalocean|oracle|linode|akamai|vultr|hetzner|ovh|alibaba|tencent|baidu|huawei/i;
export const atCloudProviders = (hosts) => hosts.filter((h) => CLOUD.test(h.org ?? "")).length;

export function matchesPick(host, pick) {
  switch (pick?.kind) {
    case "host": return host.host === pick.value;
    case "cc": return host.country_iso === pick.value;
    case "asn": return Number(host.asn) === pick.value;
    case "name": return host.urls.some((u) => fileOf(u) === pick.value);
    default: return false;
  }
}

export function pickText(hosts, pick) {
  if (!hosts.length || !["host", "cc", "asn", "name"].includes(pick?.kind)) return "";
  const found = hosts.filter((h) => matchesPick(h, pick));
  const all = `${formatNumber(hosts.length)} download servers`;
  if (pick.kind === "host") {
    const [h] = found;
    if (!h) return `Not among the ${all} seen so far.`;
    return `Asked for ${plural(h.url_count, "file")}, ${plural(h.attempts, "time")} in all, ${lifetime(h).oneDay ? "on" : "from"} ${lifetime(h).text}.`;
  }
  const count = found.length ? formatNumber(found.length) : "None";
  const are = found.length > 1 ? "are" : "is";
  if (pick.kind === "cc") return `${count} of ${all} ${are} there.`;
  if (pick.kind === "asn") return `${count} of ${all} ${are} in this network.`;
  // The API names at most ten files of a server, so there may be more of them.
  const least = found.length && hosts.some((h) => h.url_count > h.urls.length) ? "at least " : "";
  return found.length ? `A file with this name was on ${least}${count} of ${all}.` : `None of ${all} had a file with this name.`;
}
