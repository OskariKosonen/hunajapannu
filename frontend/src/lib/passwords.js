/**
 * The k-anonymous password lookup, shared by the password check and the login
 * on the Try it page. See components/PasswordCheck.jsx for why it works this
 * way.
 */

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
