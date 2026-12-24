/**
 * What a reader can follow from page to page: a country, a network, a server
 * that hands out payloads, a payload's file name, or a username and password.
 *
 * Kept to things that turn up under more than one question, or that a page
 * can say something about from data it has loaded anyway. In the address as
 * ?pick=cc:NL, written and read by lib/pickKey.js. This file is about showing
 * one.
 *
 *   pickKey(kind, value)       the key, for <PickLink pick={…}>
 *   credPick(username, password)  the same for a login
 *   describePick(key) -> { id, kind, value, label, mono, places } | null
 *     places  [{ view, anchor }], the pages it can turn up on
 */

import { countryFlag, countryName } from "./format";
import { defangUrl } from "./defang";
import { parsePick, pickKey } from "./pickKey";

export { pickKey };

export const credPick = (username, password) => pickKey("cred", { username, password });

const PLACES = {
  cc: [{ view: "who", anchor: "map" }, { view: "left", anchor: "servers" }],
  asn: [{ view: "who", anchor: "networks" }, { view: "left", anchor: "servers" }],
  host: [{ view: "left", anchor: "servers" }],
  name: [{ view: "left", anchor: "servers" }],
  cred: [{ view: "guess", anchor: "pairs" }],
};

const LABELS = {
  cc: (iso) => `${countryFlag(iso)} ${countryName(iso)}`,
  // Whoever has the network's name loaded gives it; see usePickFact.
  asn: (asn) => `AS${asn}`,
  host: (host) => defangUrl(host),
  name: (name) => name,
  cred: ({ username, password }) => `${username || "(no username)"} / ${password || "(no password)"}`,
};

export function describePick(key) {
  if (!key || key.length > 400) return null; // a hand-made link
  const pick = parsePick(key);
  if (!pick) return null;
  return {
    id: pickKey(pick.kind, pick.value),
    ...pick,
    label: LABELS[pick.kind](pick.value),
    mono: ["host", "name", "cred"].includes(pick.kind),
    places: PLACES[pick.kind],
  };
}
