/**
 * What passwords are made of, and the k-anonymous lookup shared by the password
 * check and the login on the Try it page. See components/PasswordCheck.jsx for
 * why the lookup works the way it does.
 */

/**
 * The shapes /creds/anatomy counts, in the order it checks them, so every
 * password is exactly one of them. `among` finishes "Yellow ones …".
 */
export const PASSWORD_KINDS = [
  { id: "same", label: "The username again", example: "admin / admin", among: "repeat the username" },
  { id: "digits", label: "Digits only", example: "123456", among: "are digits only" },
  { id: "letters", label: "Letters only", example: "password, qwerty", among: "are letters only" },
  { id: "mixed", label: "A mix", example: "admin123, P@ssw0rd", among: "mix letters, digits and symbols" },
  { id: "empty", label: "No password", example: "an empty string", among: "have no password" },
];

/** The kind of one login, by the same rules as the API's. */
export function passwordKind({ username, password }) {
  if (!password) return "empty";
  if (password === username) return "same";
  if (/^[0-9]+$/.test(password)) return "digits";
  return /^[A-Za-z]+$/.test(password) ? "letters" : "mixed";
}

/** The length at which the running total of attempts first reaches half. */
export function medianLength(lengths, attempts) {
  let running = 0;
  for (const { length, attempts: n } of lengths) {
    running += n;
    if (running * 2 >= attempts) return length;
  }
  return null;
}

// Three characters, not HIBP's five: the prefix has to be sized to the corpus.
export const PREFIX_LENGTH = 3;

/** Hex SHA-256 via WebCrypto. Requires a secure context (https or localhost). */
export async function sha256Hex(text) {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("This browser will not hash locally, so the check is disabled.");
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Asks how often bots tried a password. Only the first three characters of its
 * hash leave the browser; the match is found here.
 *
 * @returns {Promise<{ prefix: string, candidates: number, hit: object|null }>}
 *   hit is { suffix, pairs, attempts, usernames }
 */
export async function lookupPassword(endpoint, password) {
  const hash = await sha256Hex(password);
  const prefix = hash.slice(0, PREFIX_LENGTH);
  const suffix = hash.slice(PREFIX_LENGTH);
  const res = await fetch(`${endpoint}/${prefix}`);
  if (!res.ok) throw new Error(`API error ${res.status}`);
  const results = (await res.json()).results || [];
  return {
    prefix,
    candidates: results.length,
    hit: results.find((r) => String(r.suffix).toLowerCase() === suffix) || null,
  };
}
