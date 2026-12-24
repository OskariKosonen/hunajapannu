/**
 * The value of ?pick=, the one thing a visitor is following.
 *
 * Exports
 *   pickKey(kind, value)   "cc:NL", "asn:14061", "host:203.0.113.5",
 *                          "name:loader.sh", "cred:root/123456"
 *                          For a pair the value is { username, password }.
 *                          Null when there is nothing to follow.
 *   parsePick(key)         { kind, value } or null; value as it was given
 *   PICK_KINDS             { cc, asn, host, name, cred }: what each one is
 */

export const PICK_KINDS = {
  cc: "country",
  asn: "network",
  host: "download server",
  name: "file name",
  cred: "username and password",
};

// A username may hold a slash, so that one character is escaped in it. The
// rest stays readable in the address bar.
const escapeName = (text) => text.replaceAll("%", "%25").replaceAll("/", "%2F");
const unescapeName = (text) => text.replaceAll("%2F", "/").replaceAll("%25", "%");

export function pickKey(kind, value) {
  if (!Object.hasOwn(PICK_KINDS, kind) || value == null || value === "") return null;
  if (kind === "cred") return `cred:${escapeName(String(value.username ?? ""))}/${value.password ?? ""}`;
  return `${kind}:${kind === "cc" ? String(value).toUpperCase() : value}`;
}

export function parsePick(key) {
  const at = String(key ?? "").indexOf(":");
  const kind = at === -1 ? "" : key.slice(0, at);
  const rest = at === -1 ? "" : key.slice(at + 1);
  if (!Object.hasOwn(PICK_KINDS, kind) || !rest) return null;
  if (kind === "cc") return /^[a-z]{2}$/i.test(rest) ? { kind, value: rest.toUpperCase() } : null;
  if (kind === "asn") return /^\d{1,10}$/.test(rest) ? { kind, value: Number(rest) } : null;
  if (kind !== "cred") return { kind, value: rest };
  const slash = rest.indexOf("/");
  if (slash === -1) return null;
  return { kind, value: { username: unescapeName(rest.slice(0, slash)), password: rest.slice(slash + 1) } };
}
