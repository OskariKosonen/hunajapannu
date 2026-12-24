/**
 * Sentences and shares for the page about who attacks.
 *
 *   shareOf(part, whole)            "22.8%", "under 0.1%", or "" without a whole
 *   coverageNote(concentration)     how many networks it takes to cover more
 *                                   than half, or a sentence without figures
 *   fingerprintNote(clients)        what a fingerprint is, and how few there are
 *   originFact(row, share)          what is known about a country
 *   peersFact(rows, kind, value)    how many of the listed machines are there
 */
import { formatNumber } from "./format";
import { plural } from "./parts";

export function shareOf(part, whole) {
  const p = (Number(part) / Number(whole)) * 100;
  if (!Number(whole) || !Number.isFinite(p)) return "";
  return p > 0 && p < 0.1 ? "under 0.1%" : `${p.toFixed(1)}%`;
}

/**
 * A defender's question. The figures count the events whose network is known,
 * which is a few percent fewer than all of them, and say so.
 */
export function coverageNote(concentration) {
  const at = (share) => concentration?.thresholds?.find((t) => t.share === share)?.networks;
  const [most, nearly] = [at(0.8), at(0.9)];
  const plain = "A network is a company or a carrier with addresses of its own.";
  if (!most || !nearly || !(nearly > most)) return plain;
  return `${plain} Blocking the ${formatNumber(most)} busiest would have stopped 80% of the events whose network is known. For 90% it takes ${formatNumber(nearly)}.`;
}

export function fingerprintNote(clients) {
  const what = "A fingerprint comes from how the software opens a connection, so one program has the same one everywhere.";
  if (!clients?.fingerprints) return what;
  return `${plural(clients.ips, "address", "addresses")} connected in the past ${plural(clients.days, "day")}, with ${plural(clients.fingerprints, "fingerprint")} between them. ${what}`;
}

export const originFact = (row, share) =>
  `${plural(row.total, "event")} from ${plural(row.unique_ips, "address", "addresses")}${share ? `, ${share} of all` : ""}.`;

export function peersFact(rows, kind, value) {
  const field = { cc: "country_iso", asn: "asn" }[kind];
  if (!field) return "";
  const there = rows.filter((r) => r[field] === value).length;
  if (!there) return "";
  return `${formatNumber(there)} of the ${formatNumber(rows.length)} machines the botnet lists most ${there === 1 ? "is" : "are"} there.`;
}
