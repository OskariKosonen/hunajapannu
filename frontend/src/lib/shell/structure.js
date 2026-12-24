/**
 * What the scaffolding of a script means: functions, conditions, loops, cases
 * and variables. explain.js knows what programs do; this knows how the lines
 * around them hang together, and only explainLines() asks it.
 *
 * It describes what a line says and never whether it ran. "If arch is x86_64"
 * is true of the line on any machine; which branch was taken is not something
 * the text shows.
 *
 * Exports
 *   scriptShape(steps)   what has to be known before the first line:
 *                        { functions, captured, script }
 *   createStructure(shape, ctx, explain) -> { read(step) }
 *     read(step) returns
 *       null                            nothing known about it here; ask the engine
 *       { silent: true }                fi, done, }: nothing worth saying
 *       { text }                        what it says
 *       { lead: "if so"|"otherwise", rest }   "then wget …": rest is the command
 *       { text, rest }                  "x86_64) BIN=a": the text leads into rest
 */

const NAME = "[A-Za-z_]\\w*";
const FUNCTION = new RegExp(`^(?:function\\s+([\\w-]+)(?:\\s*\\(\\))?|([\\w-]+)\\s*\\(\\))\\s*(\\{[\\s\\S]*)?$`);
const quoted = (text) => `“${text}”`;
const isPlain = (text) => /^[\x20-\x7e]+$/.test(text);

const listWith = (word, items) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} ${word} ${items.at(-1)}`;

const unquote = (word) => {
  const m = word.match(/^(["'])([\s\S]*)\1$/);
  return m && !m[2].includes(m[1]) ? m[2] : word;
};

/** Words of a step, quotes kept whole; null when it is more than words. */
function wordsOf(text) {
  const words = text.match(/(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'])+/g) ?? [];
  return /[|&<>;]/.test(text.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, "")) ? null : words;
}

/** Which functions a script defines, and which only ever run inside $(…). */
export function scriptShape(steps) {
  const functions = new Set();
  for (const step of steps) {
    const m = step.match(FUNCTION);
    if (m && (m[3] || m[2])) functions.add(m[1] ?? m[2]);
  }
  const captured = new Set();
  // Every function is looked for in every step, and a pasted page of them is
  // not a script anybody reads.
  if (functions.size > 60) return { functions, captured, script: false };
  for (const name of functions) {
    const word = new RegExp(`(?:^|[^\\w-])${name}(?![\\w-])(?!\\s*\\()`);
    const inside = new RegExp(`\\$\\(\\s*${name}(?![\\w-])[^()]*\\)|\`\\s*${name}(?![\\w-])[^\`]*\``, "g");
    let calls = 0;
    let other = false;
    for (const step of steps) {
      if (new RegExp(`^function\\s+${name}(?![\\w-])`).test(step)) continue;
      calls += step.match(inside)?.length ?? 0;
      other ||= word.test(step.replace(inside, " "));
    }
    if (calls && !other) captured.add(name);
  }
  return { functions, captured, script: false };
}

/** "x86_64|amd64|armv7*" -> "arch is x86_64 or amd64, or starts with armv7". */
function armCondition(subject, patterns) {
  if (patterns.includes("*")) return "anything else";
  if (patterns.some((p) => !/^[\w./+-]+\*?$/.test(p))) return null;
  const starts = patterns.filter((p) => p.endsWith("*")).map((p) => p.slice(0, -1));
  const exact = patterns.filter((p) => !p.endsWith("*"));
  const some = (items) => (items.length > 5 ? `one of ${items.length} names such as ${items[0]}` : listWith("or", items));
  const parts = [];
  if (exact.length) parts.push(`is ${some(exact)}`);
  if (starts.length) parts.push(`starts with ${some(starts)}`);
  return `${subject} ${parts.join(", or ")}`;
}

const COMPARE = {
  "-eq": ["is", "is not"],
  "-ne": ["is not", "is"],
  "-gt": ["is more than", "is not more than"],
  "-ge": ["is at least", "is less than"],
  "-lt": ["is less than", "is at least"],
  "-le": ["is at most", "is more than"],
};

/** One [ … ] as "the path in DST is a folder", or null. */
function testPhrase(text, ctx) {
  const m = text.match(/^(!\s*)?(?:\[\[?\s+([\s\S]+?)\s+\]\]?|test\s+([\s\S]+))$/);
  if (!m) return null;
  let words = wordsOf(m[2] ?? m[3]);
  if (!words) return null;
  let not = Boolean(m[1]);
  if (words[0] === "!") {
    not = !not;
    words = words.slice(1);
  }
  const variable = (w) => unquote(w).match(new RegExp(`^\\$(?:\\{(${NAME})\\}|(${NAME}))$`));
  const nameIn = (w) => {
    const v = variable(w);
    if (v) return v[1] ?? v[2];
    return unquote(w) === "$0" ? "the script's own name" : unquote(w) === "$1" ? "the first argument" : null;
  };

  if (words.length === 1 && variable(words[0])) return `${nameIn(words[0])} ${not ? "is empty" : "has a value"}`;
  if (words.length === 2) {
    const [flag, target] = words;
    if (flag === "-z" || flag === "-n") {
      const name = nameIn(target);
      return name && `${name} ${(flag === "-z") !== not ? "is empty" : "has a value"}`;
    }
    const literal = ctx.resolve(unquote(target));
    const path = !/[$`*?]/.test(literal)
      ? literal === "." ? "the current folder" : literal
      : variable(target) ? `the path in ${nameIn(target)}` : null;
    if (!path) return null;
    switch (flag) {
      case "-d": return `${path} is ${not ? "not " : ""}a folder`;
      case "-f": return `${path} is ${not ? "not " : ""}a file`;
      case "-e": return `${path} ${not ? "does not exist" : "exists"}`;
      case "-s": return `${path} is ${not ? "missing or empty" : "a file with something in it"}`;
      case "-r": return `it ${not ? "cannot" : "can"} read ${path}`;
      case "-w": return `it ${not ? "cannot" : "can"} write to ${path}`;
      case "-x": return `it ${not ? "cannot" : "can"} run ${path}`;
      default: return null;
    }
  }
  if (words.length === 3) {
    const [left, op, right] = words;
    const name = nameIn(left);
    const value = nameIn(right) ?? (/[$`]/.test(right) ? null : unquote(right));
    if (!name || value == null || !isPlain(value || "-") || value.length > 40) return null;
    const shown = nameIn(right) ? value : /^-?\d+$/.test(value) ? value : quoted(value);
    if (op === "=" || op === "==" || op === "!=") {
      if (/[*?[]/.test(value)) return null;
      const same = (op !== "!=") !== not;
      if (value === "") return `${name} ${same ? "is empty" : "has a value"}`;
      return `${name} is ${same ? "" : "not "}${shown}`;
    }
    const words3 = COMPARE[op];
    return words3 ? `${name} ${words3[not ? 1 : 0]} ${shown}` : null;
  }
  return null;
}

/** "[ -d x ] && [ -w x ]" as one phrase, or null when any part is unclear. */
function conditionPhrase(text, ctx, functions) {
  const pieces = text.split(/\s*(&&|\|\|)\s*/);
  const joins = new Set(pieces.filter((_, i) => i % 2));
  if (joins.size > 1) return null;
  const parts = pieces
    .filter((_, i) => i % 2 === 0)
    .map((p) => testPhrase(p, ctx) ?? (functions.has(p) ? `${p} succeeds` : functions.has(p.replace(/^!\s*/, "")) ? `${p.replace(/^!\s*/, "")} fails` : null));
  if (parts.some((p) => !p)) return null;
  // "the path in dir is a folder and it can write to the path in dir"
  const tidy = parts.map((p, i) => {
    const path = parts[0].match(/^(the path in \w+|\/\S+) /)?.[1];
    return i > 0 && path ? p.replace(path, "it").replace(/^it (can|cannot) (read|run) it$/, "it $1 $2 it") : p;
  });
  return listWith(joins.has("||") ? "or" : "and", tidy);
}

const EXPANSION = new RegExp(`\\$(?:\\{(${NAME})\\}|(${NAME}))`, "g");

/** NAME=value, said in words. */
function assignmentText(name, raw, { ctx, explain, functions }) {
  if (/^(?:PATH|HIST\w*)$/.test(name)) return null; // the engine has better words
  // "$(realpath "$0")" has quotes inside its quotes, and is still one value.
  const value = /^"\$\([\s\S]*\)"$/.test(raw) ? raw.slice(1, -1) : unquote(raw);
  const inner = value.match(/^\$\((?!\()([\s\S]*)\)$/)?.[1] ?? value.match(/^`([^`]+)`$/)?.[1];
  if (inner !== undefined) {
    const called = inner.trim().match(/^[\w-]+/)?.[0];
    if (functions.has(called)) return `Runs ${called} and saves what it prints as ${name}`;
    if (/^(?:realpath|readlink\s+-f)\s+["']?\$0["']?(?:\s+2>\s*\/dev\/null)?$/.test(inner.trim())) {
      return `Finds out where the script's own file is, and saves that as ${name}`;
    }
    const found = explain(inner);
    return found?.length === 1 && !found[0].minor ? `${found[0].text}, and saves the answer as ${name}` : null;
  }
  if (value === "$?") return `Saves whether the command before it worked as ${name}`;
  if (/`|\$\(|\$\{\w+\W/.test(value)) return null;
  const used = [...new Set([...value.matchAll(EXPANSION)].map((m) => m[1] ?? m[2]))];
  if (value.replace(EXPANSION, "").includes("$")) return null;
  const resolved = ctx.resolve(value);
  const isUrl = /^(?:https?|t?ftp):\/\//i.test(resolved);
  if (used.length === 0) {
    if (value === "") return `Starts with ${name} empty`;
    if (isUrl) {
      const host = value.match(/^[a-z]+:\/\/(?:[^/@]*@)?([^/:?#]+)/i)?.[1];
      return host ? `Saves an address on ${host} as ${name}` : null;
    }
    if (/[A-Za-z0-9+/]{60,}/.test(value)) return `Saves a long block of encoded data as ${name}`;
    return isPlain(value) && value.length <= 60 ? `Sets ${name} to ${/^-?\d+$/.test(value) ? value : quoted(value)}` : null;
  }
  if (used.length === 1 && value.replace(EXPANSION, "") === "") return `Copies ${used[0]} to ${name}`;
  if (used.length > 3) return null;
  const what = isUrl ? "one address" : value.includes("/") ? "one path" : "one text";
  // ".name" is left out of a plain listing.
  const hidden = !isUrl && /\/\.(?:\w|\$)[^/]*$/.test(value) ? ". The dot in front hides the file from a plain listing" : "";
  const built = used.length === 1 ? `Builds ${what} from ${used[0]}` : `Joins ${listWith("and", used)} into ${what}`;
  return `${built}, saved as ${name}${hidden}`;
}

export function createStructure({ functions, captured, script }, ctx, explain) {
  const blocks = []; // { type, name }, innermost last
  const inside = (type) => blocks.findLast((b) => b.type === type);
  const tools = { ctx, explain, functions };
  let braces = 0;

  function open(type, name) {
    blocks.push({ type, name });
  }
  function close(type) {
    if (blocks.at(-1)?.type === type) blocks.pop();
  }

  function condition(text, prefix) {
    const phrase = conditionPhrase(text, ctx, functions);
    return phrase ? { text: `${prefix} whether ${phrase}` } : null;
  }

  function read(step) {
    const s = step.trim();
    if (!s || (s.startsWith("#") && !s.startsWith("#!"))) return { silent: true };

    const fn = s.match(FUNCTION);
    if (fn && (fn[3] || fn[2])) {
      const name = fn[1] ?? fn[2];
      // A body on one line may close on it too: "f() { id; }" arrives as
      // "f() { id" and "}".
      open("function", name);
      return { text: `Defines a block of steps called ${name}` };
    }
    if (/^\{$/.test(s)) {
      if (!inside("function")) braces++;
      return { silent: true };
    }
    if (/^\}(?:$|[\s)|&>])/.test(s)) {
      if (braces) braces--;
      else close("function");
      return s === "}" ? { silent: true } : null;
    }
    if (/^fi\b/.test(s)) {
      close("if");
      return { silent: true };
    }
    if (/^done\b/.test(s)) {
      close("loop");
      return /[<|]/.test(s) ? null : { silent: true };
    }
    if (/^esac\b/.test(s)) {
      close("case");
      return { silent: true };
    }
    if (/^(?:then|do|else)$/.test(s)) return { silent: true };

    let m = s.match(/^case\s+(\S+)\s+in\b\s*([\s\S]*)$/);
    if (m) {
      const v = unquote(m[1]).match(new RegExp(`^\\$\\{?(${NAME})\\}?$`))?.[1];
      open("case", v ?? null);
      return v ? { text: `Chooses what to do by the value of ${v}` } : null;
    }
    if (blocks.at(-1)?.type === "case" && (m = s.match(/^\(?([^()$`"']+)\)\s*([\s\S]*)$/))) {
      const patterns = m[1].split("|").map((p) => p.trim());
      const phrase = armCondition(blocks.at(-1).name ?? "it", patterns);
      if (!phrase) return null;
      const text = phrase === "anything else" ? "For anything else" : `If ${phrase}`;
      return m[2] ? { text, rest: m[2] } : { text: `${text}:` };
    }

    if ((m = s.match(/^then\s+([\s\S]+)$/))) return { lead: "if so", rest: m[1] };
    if ((m = s.match(/^else\s+([\s\S]+)$/))) return { lead: "otherwise", rest: m[1] };
    if ((m = s.match(/^do\s+([\s\S]+)$/))) return { lead: "each time", rest: m[1] };
    if ((m = s.match(/^if\s+([\s\S]+)$/))) {
      open("if");
      return condition(m[1], "Checks");
    }
    if ((m = s.match(/^elif\s+([\s\S]+)$/))) return condition(m[1], "Otherwise checks");
    if ((m = s.match(/^(while|until)\s+([\s\S]+)$/))) {
      open("loop");
      if (m[1] === "while" && /^(?:true|:|\[ 1 \])$/.test(m[2])) return { text: "Repeats the steps below until something stops it" };
      const phrase = conditionPhrase(m[2], ctx, functions);
      return phrase ? { text: `Repeats the steps below ${m[1] === "while" ? "as long as" : "until"} ${phrase}` } : null;
    }
    if ((m = s.match(new RegExp(`^for\\s+(${NAME})\\s+in\\s+([\\s\\S]+)$`)))) {
      open("loop");
      const items = wordsOf(m[2])?.map(unquote);
      if (!items || items.some((i) => /[$`*?{(]/.test(i) || !isPlain(i))) return null;
      if (items.length === 1) return { text: `Runs the steps below with ${m[1]} set to ${items[0]}` };
      const what = items.every((i) => i.startsWith("/")) ? "paths" : "values";
      const shown = items.length <= 4 ? `: ${listWith("and", items)}` : `, starting with ${items[0]}`;
      return shown.length > 90 ? null : { text: `Repeats the steps below for each of ${items.length} ${what}${shown}` };
    }
    if (/^for\b|^select\b/.test(s)) {
      open("loop");
      return null;
    }

    // "exit" typed at the prompt is logging out, which the engine says.
    if ((m = s.match(/^(return|exit)(?:\s+(\d+))?$/)) && (script || m[1] === "return")) {
      const what = m[1] === "return" ? "Ends this block of steps" : "Stops the script";
      const how = m[2] === undefined ? "" : m[2] === "0" ? ", reporting success" : ", reporting a failure";
      return { text: `${what}${how}` };
    }
    if (s === "break") return { text: "Leaves the loop" };
    if (s === "continue") return { text: "Goes on to the next round of the loop" };
    if (s === "wait") return { text: "Waits for everything started in the background to finish" };

    m = s.match(new RegExp(`^(?:(?:local|readonly|export|declare)\\s+)?(${NAME})=([\\s\\S]*)$`));
    if (m && (m[2] === "" || wordsOf(m[2])?.length === 1 || /^"?\$\([\s\S]*\)"?$|^`[^`]*`$/.test(m[2]))) {
      const text = assignmentText(m[1], m[2], tools);
      return text ? { text } : null;
    }

    const words = wordsOf(s);
    if (words && functions.has(words[0])) return { text: `Runs the steps called ${words[0]}` };
    if (words?.[0] === "echo" && words.length === 2) {
      const block = inside("function");
      const v = unquote(words[1]);
      const name = v.match(new RegExp(`^\\$\\{?(${NAME})\\}?$`))?.[1];
      const back = block && captured.has(block.name);
      if (name) return { text: back ? `Gives back ${name} as the answer` : `Prints the value of ${name}` };
      if (back && isPlain(v) && v.length <= 40 && !/[$`\\]/.test(v)) return { text: `Gives back ${quoted(v)} as the answer` };
    }
    if (words?.[0] === "rm") {
      const targets = words.slice(1).filter((w) => !w.startsWith("-"));
      const v = targets.length === 1 && unquote(targets[0]).match(new RegExp(`^\\$\\{?(${NAME})\\}?$`))?.[1];
      const known = v && (ctx.isSelf(`$${v}`) || ctx.fetched.has(targets[0]) || ctx.fetched.has(`$${v}`) || !/[$`*?]/.test(ctx.resolve(`$${v}`)));
      if (v && !known) return { text: `Deletes whatever is at the path in ${v}` };
    }
    return null;
  }

  return { read };
}
