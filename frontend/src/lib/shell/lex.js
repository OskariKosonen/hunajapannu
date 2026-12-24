/**
 * Splits a shell line into words and operators.
 *
 * Used twice: by the simulated shell, which goes on to expand and run the
 * words, and by explain.js, which only reads them. Nothing here evaluates
 * anything.
 *
 * A word keeps its pieces with the quote each came in, because quoting decides
 * what may be expanded later: "$HOME" becomes a path, '$HOME' stays as typed.
 */

const OPERATORS = ["&>>", "<<<", "<<-", "&&", "||", "&>", "|&", "<<", ">>", ">&", "<&", "<>", ">|", ";;", ";", "|", "&", ">", "<", "(", ")", "\n"];
const isSpace = (ch) => ch === " " || ch === "\t" || ch === "\r";

/** Index just past the bracket that closes the one at `open`, or the end. */
export function closingParen(text, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && quote !== "'") i++;
    else if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) return i + 1;
  }
  return text.length;
}

/**
 * @param {string} line
 * @returns {{ tokens: Array<object>, unterminated: string|null }} tokens are
 *   { type: "word", parts: [{ text, quote }] } or { type: "op", op, fd }
 */
export function lex(line) {
  const tokens = [];
  let word = null;
  let unterminated = null;
  let i = 0;

  const add = (text, quote) => {
    if (!word) word = { type: "word", parts: [] };
    const last = word.parts[word.parts.length - 1];
    if (last && last.quote === quote) last.text += text;
    else word.parts.push({ text, quote });
  };
  const flush = () => {
    if (word) tokens.push(word);
    word = null;
  };

  while (i < line.length) {
    const ch = line[i];
    if (isSpace(ch)) {
      flush();
      i++;
    } else if (ch === "\\") {
      // A backslash quotes the one character after it; before a newline it
      // joins the two lines.
      if (line[i + 1] !== "\n") add(line[i + 1] ?? "\\", "'");
      i += 2;
    } else if (ch === "'") {
      const end = line.indexOf("'", i + 1);
      if (end === -1) unterminated = "'";
      add(line.slice(i + 1, end === -1 ? line.length : end), "'");
      i = end === -1 ? line.length : end + 1;
    } else if (ch === '"') {
      i++;
      add("", '"');
      let closed = false;
      while (i < line.length) {
        if (line[i] === '"') {
          closed = true;
          i++;
          break;
        }
        if (line[i] === "\\" && '"\\$`'.includes(line[i + 1] ?? " ")) {
          // An escaped $ must not be expanded later, so it leaves the
          // double-quoted run.
          add(line[i + 1], line[i + 1] === "$" || line[i + 1] === "`" ? "'" : '"');
          i += 2;
        } else if (line[i] === "$" && line[i + 1] === "(") {
          const end = closingParen(line, i + 1);
          add(line.slice(i, end), '"');
          i = end;
        } else {
          add(line[i], '"');
          i++;
        }
      }
      if (!closed) unterminated = '"';
    } else if (ch === "$" && line[i + 1] === "(") {
      const end = closingParen(line, i + 1);
      add(line.slice(i, end), null);
      i = end;
    } else if (ch === "`") {
      const end = line.indexOf("`", i + 1);
      if (end === -1) unterminated = "`";
      add(line.slice(i, end === -1 ? line.length : end + 1), null);
      i = end === -1 ? line.length : end + 1;
    } else if (ch === "#" && !word) {
      while (i < line.length && line[i] !== "\n") i++;
    } else {
      const op = OPERATORS.find((o) => line.startsWith(o, i));
      if (op) {
        // "2>" is a redirection of descriptor 2, not a word "2".
        let fd = null;
        if (/^[<>]/.test(op) && word?.parts.length === 1 && word.parts[0].quote === null && /^\d$/.test(word.parts[0].text)) {
          fd = Number(word.parts[0].text);
          word = null;
        }
        flush();
        tokens.push({ type: "op", op, fd });
        i += op.length;
      } else {
        add(ch, null);
        i++;
      }
    }
  }
  flush();
  return { tokens, unterminated };
}

/** The word as typed, without its quotes and with nothing expanded. */
export const wordText = (word) => word.parts.map((p) => p.text).join("");
