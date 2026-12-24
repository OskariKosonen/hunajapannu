/**
 * Sentences made of parts, so that a page can turn some of the words into
 * links without looking for them in a string.
 *
 * A part is { text } and at most one of
 *   pick    a ?pick= value (lib/pickKey.js): following it
 *   filter  { kind, value }: narrowing the figure or table below
 *
 * Exports
 *   say`An address in ${{ text: "Czechia", pick: "cc:CZ" }} that …`  -> parts
 *     Strings and numbers join the text around them; null and "" vanish.
 *     An array of parts is put in as it is.
 *   textOf(parts)        the sentence as plain text
 *   plural(n, one, many) "1 file", "12 files", "1,234 files"
 *   listOf(items)        "a, b and c"
 */

import { formatNumber } from "./format";

export function say(strings, ...values) {
  const parts = [];
  const add = (part) => {
    if (!part.text) return;
    const last = parts.at(-1);
    if (last && !last.pick && !last.filter && !part.pick && !part.filter) last.text += part.text;
    else parts.push({ ...part });
  };
  strings.forEach((s, i) => {
    add({ text: s });
    const v = values[i];
    if (Array.isArray(v)) v.forEach(add);
    else if (v !== null && typeof v === "object") add(v);
    else if (v != null) add({ text: String(v) });
  });
  return parts;
}

export const textOf = (parts) => parts.map((p) => p.text).join("");

export const plural = (n, one, many = `${one}s`) => `${formatNumber(n)} ${Number(n) === 1 ? one : many}`;

export const listOf = (items) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
