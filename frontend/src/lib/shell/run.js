/**
 * A small shell that runs nowhere.
 *
 * run(state, line) takes the state of a simulated machine and one line of
 * input, and returns the next state and what the line printed. It is a pure
 * function: no network, no eval, no DOM and no clock of its own, so a session
 * can be replayed in a test exactly.
 *
 * It covers what bots type on the real honeypot: ; && || | & redirections,
 * quotes, $VARIABLES, $(…), * and ?. It does not run if, for or while, and
 * says so. An unknown command answers the way bash does.
 *
 * Input is hostile by assumption, if only out of curiosity, so everything that
 * could grow is capped: the line, a variable, a file, the disk, the output,
 * the commands one line may start, and how deep scripts may call each other.
 */

import { MAX_ENTRIES, MAX_FILE_CHARS, createDisk, listDir, makeFile, parentOf, resolvePath } from "./fs";
import { closingParen, lex, wordText } from "./lex";
import { PROGRAMS } from "./programs";

export const MAX_INPUT = 300;
const MAX_OUTPUT = 6000;
const MAX_VALUE = 1000;
const MAX_STEPS = 60;
const MAX_DEPTH = 4;
const MAX_HISTORY = 200;

const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done", "case", "esac", "function", "select", "{", "}", "[["]);

/** A machine as it looks to somebody who has just logged in. */
export function createMachine(username, now) {
  // The name ends up in paths and in ps, so it is held to what a login allows.
  const user = String(username).replace(/[^\w.-]/g, "_").slice(0, 32) || "root";
  const home = user === "root" ? "/root" : `/home/${user}`;
  return {
    user,
    uid: user === "root" ? 0 : 1000,
    home,
    cwd: home,
    previous: home,
    env: new Map([
      ["HOME", home],
      ["USER", user],
      ["SHELL", "/bin/bash"],
      ["PATH", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"],
      ["LANG", "C.UTF-8"],
    ]),
    disk: createDisk(user, home),
    crontab: "",
    history: [],
    status: 0,
    loggedInAt: now,
    bootedAt: now - (41 * 86400 + 5 * 3600 + 12 * 60) * 1000,
  };
}

/** "root@server:~#" */
export const promptOf = (state) => {
  const at = state.cwd === state.home ? "~" : state.cwd.startsWith(`${state.home}/`) ? `~${state.cwd.slice(state.home.length)}` : state.cwd;
  return `${state.user}@server:${at}${state.uid === 0 ? "#" : "$"}`;
};

/**
 * @param {object} previous the machine, from createMachine() or an earlier run
 * @param {string} input    one line; anything past MAX_INPUT is dropped
 * @param {number} now      milliseconds, for uptime, dates and file times
 * @returns {{ state: object, output: Array<{ kind: "out"|"err"|"note", text: string }>,
 *   programs: string[], exited: boolean, cleared: boolean }}
 *   programs lists the known programs the line started, in order
 */
export function run(previous, input, now) {
  const line = String(input).slice(0, MAX_INPUT).trim();
  // A copy to write to: a line that throws halfway leaves the old one intact.
  const state = { ...previous, disk: new Map(previous.disk), env: new Map(previous.env), history: [...previous.history] };
  const session = { state, now, output: [], size: 0, steps: 0, programs: [], exited: false, cleared: false };
  if (line) {
    state.history = [...state.history, line].slice(-MAX_HISTORY);
    state.status = runScript(line, session, 0);
  }
  return { state, output: session.output, programs: session.programs, exited: session.exited, cleared: session.cleared };
}

/** Shows text, joining it to what is already there when it is the same kind. */
function show(session, kind, text) {
  if (!text || session.size >= MAX_OUTPUT) return;
  let shown = text;
  if (session.size + text.length > MAX_OUTPUT) shown = `${text.slice(0, MAX_OUTPUT - session.size)}\n[output cut short]\n`;
  session.size += text.length;
  const last = session.output[session.output.length - 1];
  if (last && last.kind === kind && kind !== "note") last.text += shown;
  else session.output.push({ kind, text: shown });
}

/* ------------------------------------------------------------------------ */
/* Parsing                                                                   */
/* ------------------------------------------------------------------------ */

/** Tokens -> [{ op, cmds }] or { error } or { note }. */
function parse(line) {
  const { tokens, unterminated } = lex(line);
  if (unterminated) {
    return { error: `bash: unexpected EOF while looking for matching \`${unterminated}'\nbash: syntax error: unexpected end of file\n` };
  }
  const items = [];
  let op = null;
  let cmds = [{ words: [], redirects: [] }];
  let depth = 0;
  const unexpected = (what) => ({ error: `bash: syntax error near unexpected token \`${what === "\n" ? "newline" : what}'\n` });

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const cmd = cmds[cmds.length - 1];
    const empty = !cmd.words.length && !cmd.redirects.length;
    if (t.type === "word") {
      if (empty && KEYWORDS.has(wordText(t)) && t.parts.length === 1 && !t.parts[0].quote) {
        return { note: "This simulated shell runs commands one after another. It does not know if, for, while or functions." };
      }
      cmd.words.push(t);
    } else if (t.op === "(") {
      // Brackets only group. "f() {" would define a function.
      if (!empty) return unexpected("(");
      depth++;
    } else if (t.op === ")") {
      if (!depth) return unexpected(")");
      depth--;
    } else if (/^(?:<<|<<-|<<<)$/.test(t.op)) {
      return { note: "This simulated shell has no here-documents. Try echo with > instead." };
    } else if (/[<>]/.test(t.op)) {
      const target = tokens[++i];
      if (target?.type !== "word") return unexpected(target?.op ?? "\n");
      cmd.redirects.push({ op: t.op, fd: t.fd, target });
    } else if (t.op === "|" || t.op === "|&") {
      if (empty) return unexpected(t.op);
      cmds.push({ words: [], redirects: [] });
    } else {
      // ; && || & and newline end a pipeline.
      if (empty && t.op !== "\n") return unexpected(t.op);
      if (!empty) items.push({ op, cmds });
      if (!empty) op = t.op;
      cmds = [{ words: [], redirects: [] }];
    }
  }
  const last = cmds[cmds.length - 1];
  if (last.words.length || last.redirects.length) items.push({ op, cmds });
  else if (cmds.length > 1 || op === "&&" || op === "||") return { error: "bash: syntax error: unexpected end of file\n" };
  if (depth) return { error: "bash: syntax error: unexpected end of file\n" };
  return { items };
}

/* ------------------------------------------------------------------------ */
/* Expansion                                                                 */
/* ------------------------------------------------------------------------ */

/** Replaces $NAME, ${NAME}, $?, $$ and $(…) in one piece of a word. */
function expandText(text, session, depth) {
  let out = "";
  for (let i = 0; i < text.length && out.length < MAX_VALUE; i++) {
    const rest = text.slice(i);
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end === -1) return out + rest;
      out += capture(text.slice(i + 1, end), session, depth);
      i = end;
      continue;
    }
    if (text[i] !== "$") {
      out += text[i];
      continue;
    }
    if (rest.startsWith("$((")) {
      const m = rest.match(/^\$\(\(\s*(\d{1,9})\s*([-+*])\s*(\d{1,9})\s*(?:([-+])\s*(\d{1,9})\s*)?\)\)/);
      if (m) {
        const [a, b, c] = [Number(m[1]), Number(m[3]), Number(m[5] ?? 0)];
        const first = m[2] === "*" ? a * b : m[2] === "+" ? a + b : a - b;
        out += String(m[4] === "-" ? first - c : first + c);
        i += m[0].length - 1;
        continue;
      }
    }
    if (rest.startsWith("$(")) {
      const end = closingParen(text, i + 1);
      out += capture(text.slice(i + 2, end - 1), session, depth);
      i = end - 1;
      continue;
    }
    const m = rest.match(/^\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*)|([?$#0]))/);
    if (!m) {
      out += "$";
      continue;
    }
    if (m[3]) out += { "?": String(session.state.status), $: "2201", "#": "0", 0: "bash" }[m[3]];
    else out += session.state.env.get(m[1] ?? m[2]) ?? "";
    i += m[0].length - 1;
  }
  return out.slice(0, MAX_VALUE);
}

/** What $(…) becomes: the output of the command, without the last newline. */
function capture(command, session, depth) {
  if (depth >= MAX_DEPTH) return "";
  // A subshell: what it prints is wanted, what it changes is not.
  const inner = { ...session, state: { ...session.state, disk: new Map(session.state.disk), env: new Map(session.state.env) }, output: [], size: 0 };
  runScript(command, inner, depth + 1);
  session.steps = inner.steps;
  for (const o of inner.output) if (o.kind !== "out") show(session, o.kind, o.text);
  return inner.output.filter((o) => o.kind === "out").map((o) => o.text).join("").replace(/\n+$/, "");
}

/** One word as typed -> the words it stands for. */
function expandWord(word, session, depth) {
  // Pieces that came from an unquoted $x or $(…) split on spaces, as in bash.
  let current = "";
  let globbing = false;
  let any = false;
  const words = [];
  word.parts.forEach((part, i) => {
    if (part.quote === "'") {
      current += part.text;
      any = true;
      return;
    }
    if (part.quote === '"') {
      current += expandText(part.text, session, depth);
      any = true;
      return;
    }
    let text = part.text;
    if (i === 0 && (text === "~" || text.startsWith("~/"))) text = session.state.home + text.slice(1);
    if (/[$`]/.test(text)) {
      const pieces = expandText(text, session, depth).split(/\s+/);
      pieces.forEach((piece, j) => {
        if (j > 0) {
          if (current || any) words.push(current);
          current = "";
          any = false;
        }
        current += piece;
      });
    } else {
      if (/[*?]/.test(text)) globbing = true;
      current += text;
    }
  });
  if (current || any) words.push(current);
  return globbing ? words.flatMap((w) => glob(w, session.state)) : words;
}

/** "*.sh" -> the files it matches, or the pattern itself when none do. */
function glob(word, state) {
  const slash = word.lastIndexOf("/");
  const folder = word.slice(0, slash + 1);
  const last = word.slice(slash + 1);
  if (/[*?]/.test(folder) || !/[*?]/.test(last) || last.length > 60) return [word];
  // Runs of * mean the same as one, and would only make the match slower.
  const source = last.replace(/\*+/g, "*").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  if ((last.match(/\*/g) ?? []).length > 2) return [word];
  const re = new RegExp(`^${source}$`);
  const names = listDir(state.disk, resolvePath(folder || ".", state.cwd, state.home)).filter((n) => re.test(n) && (last.startsWith(".") || !n.startsWith(".")));
  return names.length ? names.map((n) => folder + n) : [word];
}

/* ------------------------------------------------------------------------ */
/* Running                                                                   */
/* ------------------------------------------------------------------------ */

function runScript(text, session, depth) {
  const parsed = parse(text);
  if (parsed.error) {
    show(session, "err", parsed.error);
    return 2;
  }
  if (parsed.note) {
    show(session, "note", parsed.note);
    return 2;
  }
  let status = session.state.status;
  for (const { op, cmds } of parsed.items) {
    if (session.exited) break;
    if (op === "&&" && status !== 0) continue;
    if (op === "||" && status === 0) continue;
    status = runPipeline(cmds, session, depth);
    session.state.status = status;
  }
  return status;
}

function runPipeline(cmds, session, depth, input = null) {
  let stdin = input;
  let status = 0;
  for (let i = 0; i < cmds.length; i++) {
    if (++session.steps > MAX_STEPS) {
      if (session.steps === MAX_STEPS + 1) show(session, "note", "Stopped: that is more commands than this simulation runs at once.");
      return 1;
    }
    const piped = i < cmds.length - 1;
    const result = runCommand(cmds[i], session, depth, stdin, piped);
    status = result.status;
    stdin = result.stdout;
  }
  return status;
}

function runCommand(cmd, session, depth, stdin, piped) {
  const { state } = session;
  // NAME=value before anything else sets a variable.
  let words = cmd.words;
  const assigned = [];
  while (words.length) {
    const m = words[0].parts[0].quote === null && words[0].parts[0].text.match(/^([A-Za-z_]\w*)=/);
    if (!m) break;
    const [first, ...others] = words[0].parts;
    const parts = [{ ...first, text: first.text.slice(m[0].length) }, ...others];
    assigned.push([m[1], parts.map((p) => (p.quote === "'" ? p.text : expandText(p.text, session, depth))).join("").slice(0, MAX_VALUE)]);
    words = words.slice(1);
  }
  const args = words.flatMap((w) => expandWord(w, session, depth));

  // Where the output goes. Later redirections win, and 2>&1 follows stdout.
  let toFile = null;
  let errors = "show";
  let input = stdin;
  for (const r of cmd.redirects) {
    const targets = expandWord(r.target, session, depth);
    if (targets.length !== 1) {
      show(session, "err", `bash: ${wordText(r.target)}: ambiguous redirect\n`);
      return { status: 1, stdout: "" };
    }
    const [target] = targets;
    if (r.op === ">&" && /^\d$/.test(target)) {
      if ((r.fd ?? 1) === 2) errors = "out";
      continue;
    }
    if (r.op === "<" || r.op === "<>") {
      const found = context(session, depth).read(target);
      if (found.error) {
        show(session, "err", `bash: ${target}: ${found.error}\n`);
        return { status: 1, stdout: "" };
      }
      input = found.text;
      continue;
    }
    const path = resolvePath(target, state.cwd, state.home);
    if (r.fd === 2) errors = path === "/dev/null" ? "drop" : "file";
    else {
      // The file is made, or emptied, before the command runs: `cat a > a`
      // empties a, here as anywhere.
      toFile = { target, append: r.op.endsWith(">>") };
      if (r.op.startsWith("&")) errors = path === "/dev/null" ? "drop" : "out";
      const error = context(session, depth).write(target, "", { append: toFile.append });
      if (error) {
        show(session, "err", `bash: ${target}: ${error}\n`);
        return { status: 1, stdout: "" };
      }
    }
  }

  if (!args.length) {
    for (const [name, value] of assigned) state.env.set(name, value);
    return { status: 0, stdout: "" };
  }

  let stdout = "";
  const collect = (text) => {
    if (stdout.length < MAX_OUTPUT) stdout += text;
  };
  const ctx = context(session, depth);
  ctx.stdin = input;
  ctx.piped = piped || Boolean(toFile);
  ctx.out = (text) => (ctx.piped ? collect(text) : show(session, "out", text));
  ctx.err = (text) => {
    if (errors === "show") show(session, "err", text);
    else if (errors === "out") ctx.out(text);
  };
  // "X=1 cmd" sets X for that command only.
  const before = new Map(state.env);
  for (const [name, value] of assigned) state.env.set(name, value);
  const status = ctx.exec(args);
  if (assigned.length) state.env = before;

  if (toFile) {
    const error = ctx.write(toFile.target, stdout, { append: true });
    if (error) show(session, "err", `bash: ${toFile.target}: ${error}\n`);
    stdout = "";
  }
  return { status, stdout };
}

/** What a program may do. See programs.js. */
function context(session, depth) {
  const { state, now } = session;
  const own = (path) => path === state.home || path.startsWith(`${state.home}/`);
  const ctx = {
    state,
    now,
    stdin: null,
    piped: false,
    note: (text) => show(session, "note", text),
    resolve: (path) => resolvePath(path, state.cwd, state.home),
    node: (path) => state.disk.get(path),
    setVar: (name, value) => state.env.set(name, value.slice(0, MAX_VALUE)),
    mayRead: (path) => state.uid === 0 || !(path === "/root" || path.startsWith("/root/") || path === "/etc/shadow" || path.startsWith("/var/log/")),
    mayWrite: (path) => state.uid === 0 || own(path) || /^\/(?:tmp|var\/tmp|dev\/shm)\//.test(path) || path === "/dev/null",
    read(name) {
      const path = ctx.resolve(name);
      const node = state.disk.get(path);
      if (!node) return { error: "No such file or directory" };
      if (node.type === "dir") return { error: "Is a directory" };
      if (!ctx.mayRead(path)) return { error: "Permission denied" };
      if (node.live === "uptime") {
        const up = (now - state.bootedAt) / 1000;
        return { text: `${up.toFixed(2)} ${(up * 1.97).toFixed(2)}\n` };
      }
      if (node.binary) return { text: "\u007fELF (a program, not text)\n" };
      return { text: node.content };
    },
    /** Creates or changes a file. Returns what went wrong, or null. */
    write(name, text, { append = false, mode, ...extra } = {}) {
      const path = ctx.resolve(name);
      if (path === "/dev/null") return null;
      const node = state.disk.get(path);
      const folder = state.disk.get(parentOf(path));
      if (node?.type === "dir") return "Is a directory";
      if (!folder) return "No such file or directory";
      if (folder.type !== "dir") return "Not a directory";
      if (!ctx.mayWrite(path) || /^\/(?:proc|sys)\//.test(path)) return "Permission denied";
      if (node?.locked) return "Operation not permitted";
      const content = append && node ? node.content + text : text;
      if (content.length > MAX_FILE_CHARS || (!node && state.disk.size >= MAX_ENTRIES)) return "No space left on device";
      state.disk.set(path, { ...makeFile(content, mode ?? node?.mode ?? 0o644, node?.owner ?? state.user), mtime: now, ...extra });
      return null;
    },
    /** Runs a program by name, the way the shell would. */
    exec(args, via = "bash") {
      const [name, ...rest] = args;
      if (name === undefined) return 0;
      if (name.includes("/")) {
        const path = ctx.resolve(name);
        const node = state.disk.get(path);
        if (!(node?.binary && path.startsWith("/usr/bin/"))) return ctx.runFile(name, { needsMode: true });
        return ctx.exec([path.slice("/usr/bin/".length), ...rest], via);
      }
      if (!Object.hasOwn(PROGRAMS, name)) {
        if (via === "busybox") ctx.err(`${name}: applet not found\n`);
        else ctx.err(`bash: ${name}: command not found\n`);
        return 127;
      }
      if (!session.programs.includes(name)) session.programs.push(name);
      return PROGRAMS[name](rest, ctx) || 0;
    },
    runFile(name, { needsMode }) {
      const path = ctx.resolve(name);
      const node = state.disk.get(path);
      if (!node) ctx.err(`bash: ${name}: No such file or directory\n`);
      else if (node.type === "dir") ctx.err(`bash: ${name}: Is a directory\n`);
      else if (needsMode && !(node.mode & 0o111)) ctx.err(`bash: ${name}: Permission denied\n`);
      else if (node.standIn) {
        ctx.note(`Simulated: ${name} does nothing, because nothing was downloaded. On a server that had really been broken into, this is where the attacker's program would start.`);
        return 0;
      } else return ctx.script(node.content.replace(/^#!.*\n?/, ""));
      return node ? 126 : 127;
    },
    script(text) {
      if (depth >= MAX_DEPTH) {
        ctx.note("Stopped: a script here may only call other scripts a few levels deep.");
        return 1;
      }
      // A script prints where its caller prints, so its output goes through
      // the same pipe or file.
      const inner = { ...session, output: [], size: 0 };
      const status = runScript(text, inner, depth + 1);
      session.steps = inner.steps;
      for (const o of inner.output) {
        if (o.kind === "out") ctx.out(o.text);
        else if (o.kind === "err") ctx.err(o.text);
        else ctx.note(o.text);
      }
      return status;
    },
    clear() {
      session.cleared = true;
      session.output.length = 0;
      session.size = 0;
    },
    exit() {
      // Only from the prompt: `sh -c exit` ends that shell, not this one.
      if (depth === 0) session.exited = true;
      return 0;
    },
  };
  return ctx;
}
