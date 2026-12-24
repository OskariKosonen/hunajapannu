/**
 * The programs the simulated shell knows, one function each.
 *
 * A program gets its arguments as plain strings and a context to read and
 * write through. None of them can reach anything but the simulated disk: there
 * is no network call, no eval and no DOM in this directory, and wget is a
 * function that writes a stand-in file and says so.
 *
 * ctx.out(text)   standard output, which a pipe or > may carry on
 * ctx.err(text)   standard error, always shown
 * ctx.note(text)  the simulation speaking in its own voice, always shown
 *
 * Returning nothing means success; a number is the exit status.
 */

import { MACHINE, MAX_ENTRIES, MAX_FILE_CHARS, listDir, makeDir, modeString, nameOf, parentOf, removeTree, sizeOf } from "./fs";

const lines = (text) => {
  const all = text.split("\n");
  if (all[all.length - 1] === "") all.pop();
  return all;
};
const joined = (rows) => (rows.length ? `${rows.join("\n")}\n` : "");

/** Splits ["-la", "/tmp"] into { flags: Set("l","a"), rest: ["/tmp"] }. */
function options(args) {
  const flags = new Set();
  const rest = [];
  let ended = false;
  for (const a of args) {
    if (!ended && a === "--") ended = true;
    else if (!ended && a.startsWith("--")) flags.add(a.slice(2));
    else if (!ended && /^-./.test(a)) for (const c of a.slice(1)) flags.add(c);
    else rest.push(a);
  }
  return { flags, rest };
}

const pad2 = (n) => String(n).padStart(2, "0");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const clock = (d) => `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;

const upFor = (ctx) => Math.max(0, Math.floor((ctx.now - ctx.state.bootedAt) / 1000));
const uptimeLine = (ctx) => {
  const s = upFor(ctx);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return ` ${clock(new Date(ctx.now))} up ${Math.floor(s / 86400)} days, ${h}:${pad2(m)},  1 user,  load average: 0.03, 0.05, 0.01`;
};

/** Reads each named file, or standard input when there are none. */
function readInputs(ctx, program, paths) {
  if (!paths.length) return { text: ctx.stdin ?? "", status: 0 };
  let text = "";
  let status = 0;
  for (const p of paths) {
    if (p === "-") {
      text += ctx.stdin ?? "";
      continue;
    }
    const found = ctx.read(p);
    if (found.error) {
      ctx.err(`${program}: ${p}: ${found.error}\n`);
      status = 1;
    } else text += found.text;
  }
  return { text, status };
}

function writeStandIn(ctx, program, name, url) {
  const error = ctx.write(name, "This is a stand-in. The simulation downloads nothing.\n", { standIn: true, url });
  if (error) ctx.err(`${program}: ${name}: ${error}\n`);
  return !error;
}

function parseUrl(raw) {
  const m = raw.match(/^(?:(https?|ftp):\/\/)?([^/:?#\s]+)(?::(\d{1,5}))?([^\s]*)$/i);
  if (!m) return null;
  const file = m[4].split(/[?#]/)[0].split("/").pop();
  return { url: m[1] ? raw : `http://${raw}`, host: m[2], port: m[3] || (m[1]?.toLowerCase() === "https" ? "443" : "80"), file: file || "index.html" };
}

/** One "ls" row, and the long form with -l. */
function lsRow(ctx, node, label, long, human, now) {
  if (!long) return label;
  const size = sizeOf(node);
  const shown = human && size >= 1024 ? `${(size / 1024).toFixed(size < 10240 ? 1 : 0)}K` : String(size);
  const d = new Date(node.mtime ?? now - 40 * 86400_000);
  const date = `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return `${modeString(node)} 1 ${node.owner} ${node.owner} ${shown.padStart(6)} ${date} ${label}`;
}

const PROCESSES = [
  ["root", 1, "0.0", "0.5", "/sbin/init"],
  ["root", 214, "0.0", "0.7", "/lib/systemd/systemd-journald"],
  ["root", 402, "0.0", "0.3", "/usr/sbin/cron -f"],
  ["root", 431, "0.0", "0.4", "sshd: /usr/sbin/sshd -D"],
];

/** The pattern grep was given, as a RegExp, or null if it is not valid. */
function pattern(text, { fixed, ignoreCase }) {
  if (text.length > 80) return null;
  const source = fixed ? text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : text;
  // A repeated group, or several repeats in a row, can take minutes on a line
  // that almost matches.
  if (/\)[+*?{]/.test(source) || (source.match(/[^\\][+*{]/g) ?? []).length > 3) return null;
  try {
    return new RegExp(source, ignoreCase ? "i" : "");
  } catch {
    return null;
  }
}

/** head/tail: "-n 5", "-n5" and "-5" all mean five. */
function countArg(args) {
  let n = 10;
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const m = args[i].match(/^-(?:n\s*)?(\d+)$/);
    if (m) n = Number(m[1]);
    else if (args[i] === "-n" || args[i] === "-c") n = Math.abs(parseInt(args[++i], 10)) || 0;
    else rest.push(args[i]);
  }
  return { n: Math.min(n, 1000), rest };
}

/** The awk that bots use: print some columns, maybe of one line. */
function awkProgram(source) {
  const m = source.trim().match(/^(?:(?:FNR|NR)\s*==\s*(\d+)|\/([\w :]+)\/)?\s*\{\s*print\b\s*([^{}]*?);?\s*\}$/);
  if (!m) return null;
  const fields = m[3].trim() ? m[3].split(",").map((f) => f.trim()) : ["$0"];
  if (!fields.every((f) => /^(?:\$\d{1,2}|\$NF|"[^"]*")$/.test(f))) return null;
  return { line: m[1] ? Number(m[1]) : null, contains: m[2] ?? null, fields };
}

export const PROGRAMS = {
  uname(args, ctx) {
    const known = { s: "Linux", n: MACHINE.hostname, r: MACHINE.kernel, v: MACHINE.build, m: MACHINE.arch, o: "GNU/Linux" };
    const { flags, rest } = options(args);
    if (rest.length) {
      ctx.err(`uname: extra operand ‘${rest[0]}’\nTry 'uname --help' for more information.\n`);
      return 1;
    }
    const bad = [...flags].find((f) => !(f in known) && !["a", "p", "i", "all"].includes(f));
    if (bad) {
      ctx.err(`uname: invalid option -- '${bad}'\nTry 'uname --help' for more information.\n`);
      return 1;
    }
    const all = flags.has("a") || flags.has("all");
    const parts = Object.keys(known).filter((k) => all || flags.has(k));
    if (!flags.size) parts.push("s");
    ctx.out(`${parts.map((k) => known[k]).join(" ") || "unknown"}\n`);
  },
  whoami: (args, ctx) => ctx.out(`${ctx.state.user}\n`),
  id(args, ctx) {
    const { user, uid } = ctx.state;
    if (args[0] === "-u") ctx.out(`${uid}\n`);
    else ctx.out(`uid=${uid}(${user}) gid=${uid}(${user}) groups=${uid}(${user})\n`);
  },
  hostname: (args, ctx) => ctx.out(args[0] === "-I" ? "192.0.2.10 \n" : `${MACHINE.hostname}\n`),
  uptime: (args, ctx) => ctx.out(`${uptimeLine(ctx)}\n`),
  w(args, ctx) {
    const at = clock(new Date(ctx.state.loggedInAt)).slice(0, 5);
    ctx.out(`${uptimeLine(ctx)}\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT\n${ctx.state.user.slice(0, 8).padEnd(8)} pts/0    198.51.100.23    ${at}    0.00s  0.01s  0.00s w\n`);
  },
  who(args, ctx) {
    const d = new Date(ctx.state.loggedInAt);
    ctx.out(`${ctx.state.user.padEnd(8)} pts/0        ${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${clock(d).slice(0, 5)} (198.51.100.23)\n`);
  },
  last(args, ctx) {
    const d = new Date(ctx.state.loggedInAt);
    ctx.out(`${ctx.state.user.slice(0, 8).padEnd(8)} pts/0        198.51.100.23    ${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${clock(d).slice(0, 5)}   still logged in\n`);
  },
  date(args, ctx) {
    const d = new Date(ctx.now);
    ctx.out(args[0] === "+%s" ? `${Math.floor(ctx.now / 1000)}\n` : `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${clock(d)} UTC ${d.getUTCFullYear()}\n`);
  },
  nproc: (args, ctx) => ctx.out(`${MACHINE.cores}\n`),
  lscpu: (args, ctx) =>
    ctx.out(`Architecture:            x86_64\n  CPU op-mode(s):        32-bit, 64-bit\n  Byte Order:            Little Endian\nCPU(s):                  ${MACHINE.cores}\nVendor ID:               GenuineIntel\n  Model name:            ${MACHINE.cpu}\n    CPU family:          6\n    Model:               79\n    Thread(s) per core:  1\n`),
  free(args, ctx) {
    const { flags } = options(args);
    const kb = [2030396, 509256, 311420, 1524, 1209720, 1409808];
    const show = flags.has("h")
      ? kb.map((n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}Gi` : `${Math.round(n / 1024)}Mi`))
      : flags.has("m")
        ? kb.map((n) => Math.floor(n / 1024))
        : flags.has("g")
          ? kb.map((n) => Math.floor(n / 1048576))
          : kb;
    const cols = (cells) => cells.map((c) => String(c).padStart(12)).join("");
    ctx.out(`       ${cols(["total", "used", "free", "shared", "buff/cache", "available"])}\nMem:   ${cols(show)}\nSwap:  ${cols([0, 0, 0])}\n`);
  },
  df(args, ctx) {
    const h = options(args).flags.has("h");
    ctx.out(
      h
        ? "Filesystem      Size  Used Avail Use% Mounted on\nudev            965M     0  965M   0% /dev\n/dev/vda1        20G  4.1G   15G  22% /\ntmpfs           992M     0  992M   0% /dev/shm\n"
        : "Filesystem     1K-blocks    Used Available Use% Mounted on\nudev              988160       0    988160   0% /dev\n/dev/vda1       20480000 4299162  15728640  22% /\ntmpfs            1015196       0   1015196   0% /dev/shm\n"
    );
  },
  mount: (args, ctx) => ctx.out("/dev/vda1 on / type ext4 (rw,relatime)\nproc on /proc type proc (rw,nosuid,nodev,noexec)\nsysfs on /sys type sysfs (rw,nosuid,nodev,noexec)\ntmpfs on /dev/shm type tmpfs (rw,nosuid,nodev)\n"),
  ps(args, ctx) {
    const wide = args.some((a) => /[aexf]/.test(a));
    if (!wide) {
      ctx.out("    PID TTY          TIME CMD\n   2201 pts/0    00:00:00 bash\n   2214 pts/0    00:00:00 ps\n");
      return;
    }
    const rows = [...PROCESSES, [ctx.state.user, 2198, "0.0", "0.4", `sshd: ${ctx.state.user}@pts/0`], [ctx.state.user, 2201, "0.0", "0.2", "-bash"], [ctx.state.user, 2214, "0.0", "0.1", `ps ${args.join(" ")}`]];
    ctx.out(`USER         PID %CPU %MEM COMMAND\n${rows.map(([u, pid, cpu, mem, cmd]) => `${u.slice(0, 8).padEnd(8)} ${String(pid).padStart(7)} ${cpu.padStart(4)} ${mem.padStart(4)} ${cmd}`).join("\n")}\n`);
  },
  top(args, ctx) {
    ctx.out(`top -${uptimeLine(ctx)}\nTasks:   7 total,   1 running,   6 sleeping,   0 stopped,   0 zombie\n%Cpu(s):  0.3 us,  0.2 sy,  0.0 ni, 99.5 id\nMiB Mem :   1982.8 total,    304.1 free,    497.3 used,   1181.4 buff/cache\n\n    PID USER      %CPU  %MEM COMMAND\n`);
    ctx.out(joined([...PROCESSES.map(([u, pid, cpu, mem, cmd]) => `${String(pid).padStart(7)} ${u.padEnd(8)} ${cpu.padStart(5)} ${mem.padStart(5)} ${cmd.replace(/^.*\/|\s.*$/g, "")}`), `   2214 ${ctx.state.user.slice(0, 8).padEnd(8)}   0.0   0.1 top`]));
  },
  ifconfig: (args, ctx) => ctx.out("eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500\n        inet 192.0.2.10  netmask 255.255.255.0  broadcast 192.0.2.255\n\nlo: flags=73<UP,LOOPBACK,RUNNING>  mtu 65536\n        inet 127.0.0.1  netmask 255.0.0.0\n"),
  ip(args, ctx) {
    if (/^a/.test(args[0] ?? "")) ctx.out("1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536\n    inet 127.0.0.1/8 scope host lo\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    inet 192.0.2.10/24 scope global eth0\n");
    else if (/^r/.test(args[0] ?? "")) ctx.out("default via 192.0.2.1 dev eth0\n192.0.2.0/24 dev eth0 proto kernel scope link src 192.0.2.10\n");
    else {
      ctx.err("Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n");
      return 1;
    }
  },
  netstat: (args, ctx) => ctx.out("Active Internet connections (servers and established)\nProto Recv-Q Send-Q Local Address           Foreign Address         State\ntcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN\ntcp        0    208 192.0.2.10:22           198.51.100.23:51122     ESTABLISHED\n"),

  pwd: (args, ctx) => ctx.out(`${ctx.state.cwd}\n`),
  cd(args, ctx) {
    const target = args[0] === "-" ? ctx.state.previous : args[0] ?? "~";
    const path = ctx.resolve(target);
    const node = ctx.node(path);
    if (!node) ctx.err(`bash: cd: ${target}: No such file or directory\n`);
    else if (node.type !== "dir") ctx.err(`bash: cd: ${target}: Not a directory\n`);
    else if (!ctx.mayRead(path)) ctx.err(`bash: cd: ${target}: Permission denied\n`);
    else {
      ctx.state.previous = ctx.state.cwd;
      ctx.state.cwd = path;
      if (args[0] === "-") ctx.out(`${path}\n`);
      return 0;
    }
    return 1;
  },
  ls(args, ctx) {
    const { flags, rest } = options(args);
    if (flags.has("help")) {
      ctx.out("Usage: ls [OPTION]... [FILE]...\nList information about the FILEs (the current directory by default).\n");
      return 0;
    }
    const long = flags.has("l");
    const human = flags.has("h");
    let status = 0;
    const targets = rest.length ? rest : ["."];
    const files = [];
    const dirs = [];
    for (const t of targets) {
      const path = ctx.resolve(t);
      const node = ctx.node(path);
      if (!node) {
        ctx.err(`ls: cannot access '${t}': No such file or directory\n`);
        status = 2;
      } else if (node.type === "dir" && !flags.has("d")) dirs.push([t, path]);
      else files.push(lsRow(ctx, node, t, long, human, ctx.now));
    }
    const separate = (rows) => (long || flags.has("1") || ctx.piped ? joined(rows) : rows.length ? `${rows.join("  ")}\n` : "");
    ctx.out(separate(files));
    for (const [t, path] of dirs) {
      if (!ctx.mayRead(path)) {
        ctx.err(`ls: cannot open directory '${t}': Permission denied\n`);
        status = 2;
        continue;
      }
      if (targets.length > 1) ctx.out(`${t}:\n`);
      let names = listDir(ctx.state.disk, path);
      if (!flags.has("a") && !flags.has("A")) names = names.filter((n) => !n.startsWith("."));
      const rows = names.map((n) => [n, ctx.node(path === "/" ? `/${n}` : `${path}/${n}`)]);
      if (flags.has("a")) rows.unshift([".", ctx.node(path)], ["..", ctx.node(parentOf(path)) ?? ctx.node(path)]);
      if (long) ctx.out(`total ${rows.length * 4}\n`);
      ctx.out(separate(rows.map(([n, node]) => lsRow(ctx, node, n, long, human, ctx.now))));
    }
    return status;
  },
  cat(args, ctx) {
    const { flags, rest } = options(args);
    if (flags.has("help")) {
      ctx.out("Usage: cat [OPTION]... [FILE]...\nConcatenate FILE(s) to standard output.\n");
      return 0;
    }
    const { text, status } = readInputs(ctx, "cat", rest);
    ctx.out(flags.has("n") ? joined(lines(text).map((l, i) => `${String(i + 1).padStart(6)}\t${l}`)) : text);
    return status;
  },
  head(args, ctx) {
    const { n, rest } = countArg(args);
    const { text, status } = readInputs(ctx, "head", rest);
    ctx.out(joined(lines(text).slice(0, n)));
    return status;
  },
  tail(args, ctx) {
    const { n, rest } = countArg(args);
    const { text, status } = readInputs(ctx, "tail", rest);
    ctx.out(joined(n ? lines(text).slice(-n) : []));
    return status;
  },
  grep(args, ctx) {
    const { flags, rest } = options(args);
    const [text, ...paths] = rest;
    if (text === undefined) {
      ctx.err("Usage: grep [OPTION]... PATTERNS [FILE]...\n");
      return 2;
    }
    const re = pattern(text, { fixed: flags.has("F"), ignoreCase: flags.has("i") });
    if (!re) {
      ctx.note("This simulation only understands simple grep patterns.");
      return 2;
    }
    const input = readInputs(ctx, "grep", paths);
    const hits = lines(input.text).filter((l) => re.test(l.slice(0, 300)) !== flags.has("v"));
    if (flags.has("c")) ctx.out(`${hits.length}\n`);
    else if (!flags.has("q")) ctx.out(joined(hits));
    return hits.length ? 0 : 1;
  },
  wc(args, ctx) {
    const { flags, rest } = options(args);
    const { text, status } = readInputs(ctx, "wc", rest);
    const counts = [
      ["l", (text.match(/\n/g) ?? []).length],
      ["w", (text.match(/\S+/g) ?? []).length],
      ["c", text.length],
    ].filter(([k]) => !flags.size || flags.has(k));
    ctx.out(`${[...counts.map(([, n]) => n), ...rest.slice(0, 1)].join(" ")}\n`);
    return status;
  },
  cut(args, ctx) {
    const joinedArgs = args.join("\u0000");
    const delimiter = joinedArgs.match(/-d\0?([^\0])/)?.[1] ?? "\t";
    const field = joinedArgs.match(/-f\0?(\d+)(-(\d+)?)?/);
    if (!field) {
      ctx.err("cut: you must specify a list of bytes, characters, or fields\n");
      return 1;
    }
    const from = Number(field[1]);
    const to = field[2] ? Number(field[3] ?? Infinity) : from;
    ctx.out(joined(lines(ctx.stdin ?? "").map((l) => (l.includes(delimiter) ? l.split(delimiter).slice(from - 1, to).join(delimiter) : l))));
  },
  awk(args, ctx) {
    const program = awkProgram(args.find((a) => a.includes("{")) ?? "");
    if (!program) {
      ctx.note("This simulation only understands awk when it prints columns.");
      return 2;
    }
    const at = args.findIndex((a) => a.startsWith("-F"));
    const separator = at === -1 ? null : args[at].slice(2) || args[at + 1];
    const rows = lines(ctx.stdin ?? "")
      .filter((l, i) => (program.line ? i + 1 === program.line : true) && (program.contains ? l.includes(program.contains) : true))
      .map((l) => {
        const cells = separator ? l.split(separator) : l.trim().split(/\s+/);
        return program.fields
          .map((f) => (f === "$0" ? l : f === "$NF" ? cells[cells.length - 1] : f[0] === '"' ? f.slice(1, -1) : cells[Number(f.slice(1)) - 1] ?? ""))
          .join(" ");
      });
    ctx.out(joined(rows));
  },
  sort: (args, ctx) => ctx.out(joined(lines(readInputs(ctx, "sort", options(args).rest).text).sort())),
  uniq: (args, ctx) => ctx.out(joined(lines(ctx.stdin ?? "").filter((l, i, all) => l !== all[i - 1]))),

  echo(args, ctx) {
    let words = args;
    let newline = true;
    let escapes = false;
    while (words.length && /^-[neE]+$/.test(words[0])) {
      if (words[0].includes("n")) newline = false;
      if (words[0].includes("e")) escapes = true;
      words = words.slice(1);
    }
    let text = words.join(" ");
    if (escapes) text = unescape(text);
    ctx.out(text + (newline ? "\n" : ""));
  },
  printf(args, ctx) {
    const [format = "", ...values] = args;
    let i = 0;
    ctx.out(unescape(format).replace(/%[sd%]/g, (m) => (m === "%%" ? "%" : values[i++] ?? "")));
  },

  mkdir(args, ctx) {
    const { flags, rest } = options(args);
    if (!rest.length) {
      ctx.err("mkdir: missing operand\nTry 'mkdir --help' for more information.\n");
      return 1;
    }
    let status = 0;
    for (const p of rest) {
      const path = ctx.resolve(p);
      const fail = (why) => {
        ctx.err(`mkdir: cannot create directory ‘${p}’: ${why}\n`);
        status = 1;
      };
      if (ctx.node(path)) {
        if (!flags.has("p")) fail("File exists");
        continue;
      }
      const missing = [];
      for (let up = path; !ctx.node(up); up = parentOf(up)) missing.unshift(up);
      if (missing.length > 1 && !flags.has("p")) fail("No such file or directory");
      else if (ctx.node(parentOf(missing[0])).type !== "dir") fail("Not a directory");
      else if (!ctx.mayWrite(missing[0])) fail("Permission denied");
      else if (ctx.state.disk.size + missing.length > MAX_ENTRIES) fail("No space left on device");
      else for (const m of missing) ctx.state.disk.set(m, { ...makeDir(0o755, ctx.state.user), mtime: ctx.now });
    }
    return status;
  },
  touch(args, ctx) {
    let status = 0;
    for (const p of options(args).rest) {
      const node = ctx.node(ctx.resolve(p));
      const error = node ? null : ctx.write(p, "");
      if (error) {
        ctx.err(`touch: cannot touch '${p}': ${error}\n`);
        status = 1;
      }
    }
    return status;
  },
  rm(args, ctx) {
    const { flags, rest } = options(args);
    const force = flags.has("f") || flags.has("force");
    const recursive = flags.has("r") || flags.has("R") || flags.has("recursive");
    if (!rest.length && !force) {
      ctx.err("rm: missing operand\nTry 'rm --help' for more information.\n");
      return 1;
    }
    let status = 0;
    for (const p of rest) {
      const path = ctx.resolve(p);
      const node = ctx.node(path);
      let why = null;
      if (path === "/") {
        ctx.err("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n");
        status = 1;
        continue;
      }
      if (!node) why = force ? null : "No such file or directory";
      else if (node.type === "dir" && !recursive) why = "Is a directory";
      else if (!ctx.mayWrite(path)) why = "Permission denied";
      else if (/^\/(?:proc|sys|dev\/null)/.test(path)) why = "Operation not permitted";
      else if (node.locked) why = "Operation not permitted";
      else removeTree(ctx.state.disk, path);
      if (why) {
        ctx.err(`rm: cannot remove '${p}': ${why}\n`);
        status = 1;
      }
    }
    // The folder the shell stands in may have gone with it.
    if (!ctx.node(ctx.state.cwd)) ctx.state.cwd = ctx.node(ctx.state.home) ? ctx.state.home : "/";
    return status;
  },
  mv: (args, ctx) => transfer("mv", args, ctx),
  cp: (args, ctx) => transfer("cp", args, ctx),
  chmod(args, ctx) {
    const rest = args.filter((a) => !/^-[Rvfc]+$/.test(a));
    const [mode, ...paths] = rest;
    if (!mode || !paths.length) {
      ctx.err(`chmod: missing operand${mode ? ` after ‘${mode}’` : ""}\nTry 'chmod --help' for more information.\n`);
      return 1;
    }
    const change = modeChange(mode);
    if (!change) {
      ctx.err(`chmod: invalid mode: ‘${mode}’\nTry 'chmod --help' for more information.\n`);
      return 1;
    }
    let status = 0;
    for (const p of paths) {
      const path = ctx.resolve(p);
      const node = ctx.node(path);
      const why = !node ? `cannot access '${p}': No such file or directory` : !ctx.mayWrite(path) || node.locked ? `changing permissions of '${p}': Operation not permitted` : null;
      if (why) {
        ctx.err(`chmod: ${why}\n`);
        status = 1;
      } else ctx.state.disk.set(path, { ...node, mode: change(node.mode) });
    }
    return status;
  },
  chattr(args, ctx) {
    const mode = args.find((a) => /^[-+=][a-zA-Z]+$/.test(a) && !/^-[RVf]$/.test(a));
    let status = 0;
    for (const p of args.filter((a) => !/^[-+=]/.test(a))) {
      const path = ctx.resolve(p);
      const node = ctx.node(path);
      if (!node) {
        ctx.err(`chattr: No such file or directory while trying to stat ${p}\n`);
        status = 1;
      } else if (/[ia]/.test(mode ?? "")) ctx.state.disk.set(path, { ...node, locked: mode[0] === "+" });
    }
    return status;
  },

  wget(args, ctx) {
    const target = downloadArgs(args, { value: /^-(?:[a-zA-Z]*[OPTtUoe])$/, output: /^-[a-zA-Z]*O$/ });
    const url = target.url && parseUrl(target.url);
    if (!url) {
      ctx.err("wget: missing URL\nUsage: wget [OPTION]... [URL]...\n");
      return 1;
    }
    if (target.output === "-") {
      ctx.out(`# stand-in for ${url.file}: the simulation downloads nothing\n`);
      return 0;
    }
    const name = target.output ?? url.file;
    if (!/q/.test(target.flags)) {
      const at = new Date(ctx.now);
      ctx.err(`--${at.toISOString().slice(0, 10)} ${clock(at)}--  ${url.url}\nConnecting to ${url.host}:${url.port}... connected.\nHTTP request sent, awaiting response... 200 OK\nSaving to: ‘${name}’\n`);
    }
    if (!writeStandIn(ctx, "wget", name, url.url)) return 3;
    ctx.note(`Simulated: no request was made. ${nameOf(name)} is a stand-in file.`);
    return 0;
  },
  curl(args, ctx) {
    const target = downloadArgs(args, { value: /^-(?:[a-zA-Z]*[omHAuxTFdXe])$/, output: /^-[a-zA-Z]*o$/ });
    const url = target.url && parseUrl(target.url);
    if (!url) {
      ctx.err("curl: try 'curl --help' or 'curl --manual' for more information\n");
      return 2;
    }
    const name = target.output ?? (/O/.test(target.flags) ? url.file : null);
    if (!name) {
      ctx.out(`# stand-in for ${url.file}: the simulation downloads nothing\n`);
      if (!ctx.piped) ctx.note("Simulated: no request was made.");
      return 0;
    }
    if (!writeStandIn(ctx, "curl", name, url.url)) return 23;
    ctx.note(`Simulated: no request was made. ${nameOf(name)} is a stand-in file.`);
    return 0;
  },

  crontab(args, ctx) {
    if (args[0] === "-l") {
      if (!ctx.state.crontab) {
        ctx.err(`no crontab for ${ctx.state.user}\n`);
        return 1;
      }
      ctx.out(ctx.state.crontab);
    } else if (args[0] === "-r") ctx.state.crontab = "";
    else if (args[0] === "-e") {
      ctx.note("There is no text editor in this simulation. Try: echo \"* * * * * /tmp/x\" | crontab -");
      return 1;
    } else {
      const { text, status } = readInputs(ctx, "crontab", args.length ? args : ["-"]);
      if (status) return status;
      ctx.state.crontab = text.slice(0, MAX_FILE_CHARS);
    }
    return 0;
  },
  history(args, ctx) {
    if (args[0] === "-c") ctx.state.history = [];
    else {
      const n = /^\d+$/.test(args[0] ?? "") ? Number(args[0]) : ctx.state.history.length;
      const from = Math.max(0, ctx.state.history.length - n);
      ctx.out(joined(ctx.state.history.slice(from).map((h, i) => `${String(from + i + 1).padStart(5)}  ${h}`)));
    }
  },
  which(args, ctx) {
    let status = 0;
    for (const name of options(args).rest) {
      if (ctx.state.disk.has(`/usr/bin/${name}`) && !name.includes("/")) ctx.out(`/usr/bin/${name}\n`);
      else status = 1;
    }
    return status;
  },
  type(args, ctx) {
    let status = 0;
    for (const name of args) {
      if (ctx.state.disk.has(`/usr/bin/${name}`)) ctx.out(`${name} is /usr/bin/${name}\n`);
      else if (Object.hasOwn(PROGRAMS, name)) ctx.out(`${name} is a shell builtin\n`);
      else {
        ctx.err(`bash: type: ${name}: not found\n`);
        status = 1;
      }
    }
    return status;
  },
  command: (args, ctx) => (/^-[vV]$/.test(args[0] ?? "") ? PROGRAMS.which(args.slice(1), ctx) : ctx.exec(args)),
  export(args, ctx) {
    for (const a of args) {
      const m = a.match(/^([A-Za-z_]\w*)=([\s\S]*)$/);
      if (m) ctx.setVar(m[1], m[2]);
    }
  },
  unset(args, ctx) {
    for (const a of args) ctx.state.env.delete(a);
  },
  env: (args, ctx) => ctx.out(joined([...ctx.state.env].map(([k, v]) => `${k}=${v}`))),
  kill(args, ctx) {
    const pid = args.find((a) => /^\d+$/.test(a));
    ctx.err(pid ? `bash: kill: (${pid}) - No such process\n` : "kill: usage: kill [-s sigspec | -n signum | -sigspec] pid\n");
    return 1;
  },
  pkill: () => 1,
  killall(args, ctx) {
    const name = options(args).rest[0];
    ctx.err(name ? `${name}: no process found\n` : "Usage: killall [OPTION]... [--] NAME...\n");
    return 1;
  },
  sleep: () => 0,
  true: () => 0,
  ":": () => 0,
  false: () => 1,
  test: (args, ctx) => condition(args, ctx),
  "[": (args, ctx) => {
    if (args[args.length - 1] !== "]") {
      ctx.err("bash: [: missing `]'\n");
      return 2;
    }
    return condition(args.slice(0, -1), ctx);
  },
  chpasswd(args, ctx) {
    if (ctx.state.uid !== 0) {
      ctx.err("chpasswd: cannot lock /etc/passwd; try again later.\n");
      return 1;
    }
    return 0;
  },
  passwd(args, ctx) {
    ctx.note("There is no password to change here. The login was simulated too.");
    return 1;
  },

  sudo: (args, ctx) => ctx.exec(args.filter((a, i) => !(a.startsWith("-") && args.slice(0, i).every((b) => b.startsWith("-"))))),
  nohup: (args, ctx) => ctx.exec(args),
  busybox(args, ctx) {
    if (args.length) return ctx.exec(args, "busybox");
    ctx.out("BusyBox v1.35.0 (Debian 1:1.35.0-4) multi-call binary.\n");
  },
  sh: (args, ctx) => runShell(args, ctx),
  bash: (args, ctx) => runShell(args, ctx),

  clear: (args, ctx) => ctx.clear(),
  exit: (args, ctx) => ctx.exit(),
  logout: (args, ctx) => ctx.exit(),
  help(args, ctx) {
    ctx.note(`This simulated shell knows: ${HELP}. It also understands ; && || | > >> and $VARIABLES.`);
  },
};

// Shown by help: the ones worth trying, not every alias.
const HELP =
  "uname, id, whoami, hostname, uptime, w, ps, top, free, df, lscpu, ls, cd, pwd, cat, head, tail, grep, echo, wget, curl, chmod, mkdir, rm, crontab, history, which, exit";

const unescape = (text) =>
  text
    .replace(/\\x([0-9a-f]{1,2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\0?([0-3][0-7]{2})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))
    .replace(/\\([ntr\\])/g, (_, c) => ({ n: "\n", t: "\t", r: "", "\\": "\\" })[c]);

/** "+x", "755", "u+rwx", "go=" -> a function from old mode to new. */
function modeChange(mode) {
  if (/^[0-7]{3,4}$/.test(mode)) return () => parseInt(mode, 8);
  const m = mode.match(/^([ugoa]*)([-+=])([rwxst]*)$/);
  if (!m) return null;
  const who = m[1] === "" || m[1].includes("a") ? "ugo" : m[1];
  const bits = (m[3].includes("r") ? 4 : 0) | (m[3].includes("w") ? 2 : 0) | (m[3].includes("x") ? 1 : 0);
  const shift = { u: 6, g: 3, o: 0 };
  return (old) => {
    let next = old;
    for (const w of who) {
      const mask = bits << shift[w];
      if (m[2] === "+") next |= mask;
      else if (m[2] === "-") next &= ~mask;
      else next = (next & ~(7 << shift[w])) | mask;
    }
    return next;
  };
}

function downloadArgs(args, { value, output }) {
  const found = { url: null, output: null, flags: "" };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (value.test(a)) {
      found.flags += a.slice(1);
      if (output.test(a)) found.output = args[i + 1] ?? null;
      i++;
    } else if (/^-[a-zA-Z]*O-$/.test(a)) found.output = "-";
    else if (a.startsWith("--")) continue;
    else if (a.startsWith("-")) found.flags += a.slice(1);
    else found.url ??= a;
  }
  // -O is a value for wget and a switch for curl; only the switch is a flag.
  return found;
}

function transfer(program, args, ctx) {
  const { rest } = options(args);
  if (rest.length < 2) {
    ctx.err(`${program}: missing ${rest.length ? `destination file operand after '${rest[0]}'` : "file operand"}\n`);
    return 1;
  }
  const [from, to] = rest;
  const source = ctx.resolve(from);
  const node = ctx.node(source);
  if (!node) {
    ctx.err(`${program}: cannot stat '${from}': No such file or directory\n`);
    return 1;
  }
  if (node.type === "dir") {
    ctx.err(program === "cp" ? `cp: -r not specified; omitting directory '${from}'\n` : `mv: cannot move '${from}': Operation not permitted\n`);
    return 1;
  }
  let target = ctx.resolve(to);
  if (ctx.node(target)?.type === "dir") target = `${target === "/" ? "" : target}/${nameOf(source)}`;
  if (target === source) {
    ctx.err(`${program}: '${from}' and '${to}' are the same file\n`);
    return 1;
  }
  const error = ctx.write(target, node.content, { standIn: node.standIn, url: node.url, size: node.size, binary: node.binary, mode: node.mode });
  if (error || (program === "mv" && !ctx.mayWrite(source))) {
    ctx.err(`${program}: cannot ${program === "mv" ? "move" : "copy"} '${from}' to '${to}': ${error ?? "Permission denied"}\n`);
    return 1;
  }
  if (program === "mv") ctx.state.disk.delete(source);
  return 0;
}

function condition(args, ctx) {
  const negate = args[0] === "!";
  const [a, b, c] = negate ? args.slice(1) : args;
  const node = b === undefined ? null : ctx.node(ctx.resolve(b));
  const tests = {
    "-e": () => node,
    "-f": () => node?.type === "file",
    "-d": () => node?.type === "dir",
    "-s": () => node && sizeOf(node) > 0,
    "-r": () => node && ctx.mayRead(ctx.resolve(b)),
    "-w": () => node && ctx.mayWrite(ctx.resolve(b)),
    "-x": () => node && (node.type === "dir" || node.mode & 0o111),
    "-z": () => b === "",
    "-n": () => b !== "",
  };
  let result;
  if (c !== undefined) result = b === "!=" ? a !== c : b === "=" || b === "==" ? a === c : b === "-eq" ? Number(a) === Number(c) : false;
  else if (b !== undefined && Object.hasOwn(tests, a)) result = tests[a]();
  else result = Boolean(a);
  return Boolean(result) !== negate ? 0 : 1;
}

function runShell(args, ctx) {
  const at = args.findIndex((a) => /^-[a-z]*c$/.test(a));
  if (at !== -1) return ctx.script(args[at + 1] ?? "");
  const file = args.find((a) => !a.startsWith("-"));
  if (file) return ctx.runFile(file, { needsMode: false });
  if (ctx.stdin !== null) return ctx.script(ctx.stdin);
  ctx.note("This is already a shell. Type exit when you are done.");
  return 0;
}
