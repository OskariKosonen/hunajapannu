/**
 * Is a script from a visit also one of the captured files?
 *
 * The honeypot stores the text a bot ran and the files it caught apart, with
 * nothing that ties them together, but a file is known by its SHA-256 and a
 * hash of the text answers the question. It is worked out in the browser, and
 * only the hash goes to /files.
 *
 * Exports
 *   scriptHash(text)            hex SHA-256 of the text exactly as it is; null
 *                               when the browser cannot hash (no https)
 *   exactFile(hash, payload)    the row of a /files answer with that very hash,
 *                               or null. /files?search= also matches parts of a
 *                               hash and VirusTotal's descriptions
 *   findCapturedFile(endpoint, text, { signal })
 *                               both, with the request between them -> row or null.
 *                               Throws when the request fails
 *   isScript(text)              worth asking about: more than a line. "ls" is
 *                               nobody's file
 *
 * Only hash complete text. A profile cuts its commands at 1,000 characters
 * (compare `length`), and the hash of a cut script is the hash of nothing.
 */

import { sha256Hex } from "./passwords";

export async function scriptHash(text) {
  try {
    return await sha256Hex(text);
  } catch {
    return null;
  }
}

export const isScript = (text) => typeof text === "string" && text.trim().includes("\n");

export function exactFile(hash, payload) {
  if (!/^[0-9a-f]{64}$/i.test(hash ?? "")) return null;
  const wanted = hash.toLowerCase();
  return (payload?.rows ?? []).find((f) => String(f.sha256).toLowerCase() === wanted) ?? null;
}

export async function findCapturedFile(endpoint, text, { signal } = {}) {
  if (!isScript(text)) return null;
  const hash = await scriptHash(text);
  if (!hash) return null;
  const res = await fetch(`${endpoint}?search=${hash}&limit=1`, { signal });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return exactFile(hash, await res.json());
}
