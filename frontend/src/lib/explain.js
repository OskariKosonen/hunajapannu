/**
 * Shell commands in plain English.
 *
 * Most visitors cannot read "cd /tmp || cd /run; wget http://…/ssh; chmod 777
 * ssh; ./ssh; rm -rf ssh". This says what each of those steps does, so a
 * session reads as a story.
 *
 * Accuracy beats coverage. An explanation says what the command does, never
 * why somebody ran it, and a step that is not fully understood gets null and
 * shows nothing: a wrong sentence under a real command is worse than none.
 * The rules cover the commands this honeypot actually receives.
 *
 * Pure text in, text out. Nothing here runs or fetches anything.
 *
 * Exports
 *   explainLines(command, session?)    a script line by line, for showing it with
 *                                      notes beside the lines they belong to
 *   explainScript(command, session?)   one command, step by step
 *   explainStep(step)                  one step on its own
 *   describeCommand(command, session?) one command in one sentence
 *   summariseSession(events)           one visit in one or two sentences
 *   startSession()                     what one command tells the next. Give each
 *                                      command to one of the first four only,
 *                                      since each of them moves the session on
 */

import { closingParen, lex, wordText } from "./shell/lex";
import { createStructure, scriptShape } from "./shell/structure";
import { locateSteps, splitSteps } from "./steps";

// How deep "sh -c 'sh -c …'" and $(…) are followed.
const MAX_DEPTH = 4;
// Nobody reads the explanation of a step this long, and pasted binaries are
// where the pathological input is.
const MAX_STEP_CHARS = 20_000;

/* ------------------------------------------------------------------------ */
/* Names                                                                     */
/* ------------------------------------------------------------------------ */

const basename = (path) => path.replace(/\/+$/, "").split("/").pop();
const SHELLS = new Set(["sh", "bash", "ash", "dash", "zsh", "ksh"]);
const INTERPRETERS = /^(?:python[\d.]*|perl|php|ruby|node)$/;
const HOSTISH = /^(?:\d{1,3}(?:\.\d{1,3}){3}|(?:[a-z0-9_-]+\.)+[a-z][a-z0-9-]+)$/i;

const PLACES = {
  "~": "the home folder",
  "$HOME": "the home folder",
  "/": "the top-level folder",
  "..": "the folder above",
  "-": "the previous folder",
  "/tmp": "/tmp, the folder for temporary files",
  "/dev/shm": "/dev/shm, a folder kept in memory",
};

/** A file or folder as it should appear in a sentence, or null if unclear. */
function nameOf(path) {
  if (!path || /[$`*?{]/.test(path)) return null;
  const clean = path.replace(/\/+$/, "");
  if (!clean) return null;
  const name = basename(clean);
  return name.length > 40 || name === "." || name === ".." || name === "~" ? null : name;
}

/** Splits "http://1.2.3.4:81/bins/x.sh?a=1" into host and file name. */
function parseUrl(raw) {
  const m = raw.match(/^(?:[a-z]+:\/\/)?(?:[^/@]*@)?([^/:?#]+)(?::\d+)?([^?#]*)/i);
  if (!m) return null;
  const host = HOSTISH.test(m[1]) ? m[1] : null;
  if (!host && !/^[a-z]+:\/\//i.test(raw) && !raw.includes("$")) return null;
  return { host, file: nameOf(m[2]) };
}

const list = (items) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);

/* ------------------------------------------------------------------------ */
/* Clauses                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * One thing a step does.
 * kind  groups clauses for the session summary and for "try this, or that"
 * minor clauses (moving to a folder, printing a marker) give way when a step
 *       does too much to list
 * about the file it concerns, and `it` the wording to use when the clause
 *       before it was about the same file ("makes it executable")
 */
const clause = (kind, text, extra = {}) => ({ ...extra, kind, text });
const minor = (kind, text) => ({ kind, text, minor: true });

// Kinds that only ask questions and change nothing.
const LOOKING = new Set(["system", "hardware", "account", "users", "processes", "network", "files", "read", "tools", "check", "cron-list"]);

// Files whose contents say what is being asked. [pattern, text]
const READS = [
  [/^\/proc\/cpuinfo$/, "Reads the processor details"],
  [/^\/proc\/meminfo$/, "Reads how much memory there is"],
  [/^\/proc\/uptime$/, "Reads how long the machine has been running"],
  [/^\/proc\/loadavg$/, "Reads how busy the machine is"],
  [/^\/proc\/version$/, "Reads the kernel version"],
  [/^\/proc\/sys\/kernel\/osrelease$/, "Reads the kernel version"],
  [/^(?:\/proc\/sys\/kernel\/hostname|\/etc\/hostname)$/, "Reads the machine's name"],
  [/^\/proc\/mounts$|^\/proc\/(?:1|self)\/mounts$|^\/etc\/mtab$/, "Lists the mounted disks"],
  [/^\/proc\/net\/dev$/, "Reads the network traffic counters"],
  [/^\/proc\/net\/tcp6?$/, "Lists the open network connections"],
  [/^\/etc\/(?:os|lsb)-release$|^\/etc\/(?:debian_version|redhat-release|issue)$/, "Reads which Linux version this is"],
  [/^\/etc\/passwd$/, "Reads the list of user accounts"],
  [/^\/etc\/shadow$/, "Reads the file of password hashes"],
  [/^\/etc\/group$/, "Reads the list of user groups"],
  [/^\/etc\/hosts$/, "Reads the machine's list of known hosts"],
  [/^\/etc\/resolv\.conf$/, "Reads which DNS servers are used"],
  [/^\/etc\/crontab$/, "Reads the scheduled tasks"],
  [/authorized_keys$/, "Reads the SSH keys that are allowed in"],
  [/known_hosts$/, "Reads which other machines this one has connected to over SSH"],
  [/\/\.?ssh\/id_[a-z0-9]+$/, "Reads a private SSH key"],
  [/_history$/, "Reads the command history"],
  [/^\/sys\/class\/dmi\/id\//, "Reads the hardware maker's details"],
];

const FILTERS = new Set(["grep", "egrep", "fgrep", "head", "tail", "awk", "gawk", "cut", "wc", "sort", "uniq", "tr", "sed", "xargs", "cat", "tee", "column", "strings", "rev", "nl", "more", "less"]);

const quoted = (text) => `“${text}”`;

/** "\x6F\x6B" -> "ok". Bots write their markers in hex or octal. */
function decodeEscapes(text) {
  return text
    .replace(/\\x([0-9a-f]{1,2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\0?([0-3]?[0-7]{2})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))
    .replace(/\\[nrt]/g, " ");
}

const isPlain = (text) => /^[\x20-\x7e]+$/.test(text);

/** Option letters of a word list: ["-rf", "--all"] -> "rf" + long names. */
const flagsOf = (args) => args.filter((a) => /^-[^-]/.test(a)).map((a) => a.slice(1)).join("");

/** Everything that is not an option. */
const operands = (args) => args.filter((a) => !a.startsWith("-") || a === "-");

/** Phrases a target file relative to what the session did to it earlier. */
function targetPhrase(path, ctx) {
  const known = ctx.fetched.get(path) ?? ctx.fetched.get(basename(path));
  const name = nameOf(ctx.resolve(path));
  if (known) return name ? `the downloaded file ${name}` : "the downloaded file";
  return name;
}

const OWN_SCRIPT = "Deletes its own script file";

const RULES = {
  uname(args) {
    const f = flagsOf(args);
    if (operands(args).length) return null;
    if (!args.length || f === "s") return clause("system", "Asks which operating system this is");
    if (f === "m" || f === "p" || f === "i") return clause("system", "Asks what type of processor the machine has");
    if (f === "r" || f === "v" || f === "rv") return clause("system", "Asks for the kernel version");
    if (f === "n") return clause("system", "Asks for the machine's name");
    if (f === "a" || args.includes("--all")) return clause("system", "Asks for the system's name, version and processor type");
    if (!/^[snrvmpio]+$/.test(f)) return null;
    const parts = [];
    if (/[so]/.test(f)) parts.push("operating system");
    if (/n/.test(f)) parts.push("machine name");
    if (/[rv]/.test(f)) parts.push("kernel version");
    if (/[mpi]/.test(f)) parts.push("processor type");
    return clause("system", `Asks for the ${list(parts)}`);
  },
  whoami: () => clause("account", "Asks which account it is logged in as"),
  id(args) {
    const user = operands(args)[0];
    if (!user) return clause("account", "Asks which account it is logged in as and what it may do");
    return /^[\w.-]+$/.test(user) ? clause("users", `Looks up the account ${user}`) : null;
  },
  groups: () => clause("account", "Asks which groups the account belongs to"),
  w: (args) => (args.length ? null : clause("users", "Lists who else is logged in and how busy the machine is")),
  who: () => clause("users", "Lists who else is logged in"),
  last: () => clause("users", "Lists recent logins"),
  lastlog: () => clause("users", "Lists when each account last logged in"),
  hostname: (args) =>
    operands(args).length
      ? clause("config", "Changes the machine's name")
      : /[iI]/.test(flagsOf(args))
        ? clause("network", "Asks for the machine's network address")
        : clause("system", "Asks for the machine's name"),
  hostnamectl: (args) => (args.length ? null : clause("system", "Asks for the machine's name and system details")),
  arch: () => clause("system", "Asks what type of processor the machine has"),
  uptime: () => clause("system", "Asks how long the machine has been running"),
  lscpu: () => clause("hardware", "Asks for the processor details"),
  nproc: () => clause("hardware", "Counts the processor cores"),
  free: () => clause("hardware", "Asks how much memory there is and how much is free"),
  df: () => clause("hardware", "Asks how much disk space there is"),
  du: () => clause("files", "Adds up how much space files take"),
  lsblk: () => clause("hardware", "Lists the disks"),
  mount: (args) => (args.length ? null : clause("hardware", "Lists the mounted disks")),
  lspci: () => clause("hardware", "Lists the hardware in the machine"),
  dmidecode: () => clause("hardware", "Reads the hardware maker's details"),
  "nvidia-smi": () => clause("hardware", "Asks which NVIDIA graphics card the machine has"),
  "systemd-detect-virt": () => clause("system", "Asks whether this is a virtual machine"),
  lsb_release: () => clause("system", "Asks which Linux version this is"),
  sw_vers: () => clause("system", "Asks which macOS version this is"),
  top: () => clause("processes", "Lists the busiest programs and how loaded the machine is"),
  htop: () => clause("processes", "Lists the busiest programs and how loaded the machine is"),
  ps: () => clause("processes", "Lists the programs that are running"),
  pstree: () => clause("processes", "Lists the programs that are running"),
  pgrep(args) {
    const name = operands(args)[0];
    return name ? clause("processes", `Checks whether a program called ${quoted(name)} is running`) : null;
  },
  env: (args) => (args.length ? null : clause("system", "Lists the shell's settings")),
  printenv: () => clause("system", "Lists the shell's settings"),
  locale: () => clause("system", "Asks for the language settings"),
  date: (args) => (/s/.test(flagsOf(args)) ? null : clause("system", "Asks for the date and time")),
  pwd: () => clause("files", "Asks which folder it is in"),
  ifconfig: (args) => (operands(args).length > 1 ? null : clause("network", "Lists the machine's network addresses")),
  netstat: () => clause("network", "Lists the network connections and listening ports"),
  ss: () => clause("network", "Lists the network connections and listening ports"),
  arp: () => clause("network", "Lists the other machines seen on the local network"),
  route: (args) => (operands(args).length ? null : clause("network", "Asks how network traffic is routed")),
  ip(args) {
    const [what, verb] = operands(args);
    if (verb && !/^(?:s|sh|show|list|ls|get)$/.test(verb)) return null;
    if (/^a(?:ddr(?:ess)?)?$/.test(what)) return clause("network", "Lists the machine's network addresses");
    if (/^r(?:oute)?$/.test(what)) return clause("network", "Asks how network traffic is routed");
    if (/^n(?:eigh(?:bou?r)?)?$/.test(what)) return clause("network", "Lists the other machines seen on the local network");
    if (/^l(?:ink)?$/.test(what)) return clause("network", "Lists the network cards");
    return null;
  },
  ping(args) {
    const host = operands(args).find((a) => HOSTISH.test(a));
    return host ? clause("network", `Checks whether ${host} answers`) : null;
  },
  nslookup(args) {
    const host = operands(args)[0];
    return host && HOSTISH.test(host) ? clause("network", `Looks up the address of ${host}`) : null;
  },
  nmap: () => clause("scan", "Scans other machines for open ports"),
  masscan: () => clause("scan", "Scans other machines for open ports"),
  zmap: () => clause("scan", "Scans other machines for open ports"),
  history(args) {
    if (flagsOf(args).includes("c")) return clause("history", "Clears the command history");
    return args.length && !/^\d+$/.test(args[0]) ? null : clause("files", "Reads the command history");
  },
  locate(args) {
    const name = operands(args)[0];
    return name ? clause("files", `Searches the disk for files named ${quoted(name)}`) : null;
  },
  find(args) {
    if (args.some((a) => /^-(?:exec|delete|ok)/.test(a))) return null;
    const at = args.findIndex((a) => /^-i?name$/.test(a));
    return at !== -1 && args[at + 1]
      ? clause("files", `Searches for files named ${quoted(args[at + 1])}`)
      : clause("files", "Searches for files");
  },
  ls(args, ctx) {
    const targets = operands(args);
    const joined = targets.join(" ");
    if (/TelegramDesktop/.test(joined) && /smsd|ttyGSM/.test(joined)) {
      return clause("files", "Looks for Telegram data, SMS modems and stored text messages");
    }
    if (/TelegramDesktop/.test(joined)) return clause("files", "Looks for Telegram data");
    const located = targets.length === 1 && targets[0].match(/^(?:\$\(|`)(?:which|command -v)\s+([\w.-]+)[)`]$/);
    if (located) return clause("files", `Looks at the ${located[1]} program's file: its size and date`);
    if (!targets.length || joined === ".") return clause("files", "Lists the files in the current folder");
    if (targets.length > 1) return clause("files", "Checks which of these files and folders exist");
    const place = ctx.resolve(targets[0]);
    if (READS.some(([re]) => re.test(place))) return clause("files", `Checks whether ${place} exists and who may read it`);
    if (place === "/") return clause("files", "Lists the top-level folder");
    if (place === "~" || place === "$HOME") return clause("files", "Lists the files in the home folder");
    return /[$`*?]/.test(place) || place.length > 60 ? clause("files", "Lists files") : clause("files", `Lists ${place}`);
  },
  stat: () => clause("files", "Looks at a file's size and dates"),
  file: (args) => (operands(args)[0] ? clause("files", "Asks what type of file this is") : null),
  cat(args, ctx) {
    const targets = operands(args).map(ctx.resolve);
    if (!targets.length) return null;
    const known = [...new Set(targets.map((t) => READS.find(([re]) => re.test(t))?.[1]))];
    if (known.length === 1 && known[0]) return clause("read", known[0]);
    if (targets.length > 1) return null;
    if (/^(?:\/usr)?\/bin\/[\w.-]+$/.test(targets[0])) {
      return clause("read", `Reads the program file ${targets[0]}`);
    }
    const name = nameOf(targets[0]);
    return name ? clause("read", `Reads the file ${name}`) : null;
  },
  which(args) {
    const names = operands(args);
    if (!names.length || names.some((n) => !/^[\w.+-]+$/.test(n))) return null;
    if (names.length === 1 && /^(?:ls|cat|sh|bash)$/.test(names[0])) return clause("tools", `Asks where the ${names[0]} program is`);
    return clause("tools", `Checks whether ${names.length > 3 ? "certain tools are" : `${list(names)} ${names.length > 1 ? "are" : "is"}`} installed`);
  },
  "[": (args, ctx) => testClause(args.at(-1) === "]" ? args.slice(0, -1) : args, ctx),
  "[[": (args, ctx) => testClause(args.at(-1) === "]]" ? args.slice(0, -1) : args, ctx),
  test: (args, ctx) => testClause(args, ctx),

  cd(args, ctx) {
    const raw = operands(args)[0];
    const to = raw === undefined ? "~" : ctx.resolve(raw).replace(/(.)\/+$/, "$1");
    if (PLACES[to]) return minor("cd", `Moves to ${PLACES[to]}`);
    if (/[$`*?]/.test(to) || to.length > 60) return minor("cd", "Moves to another folder");
    return minor("cd", `Moves to ${to}`);
  },
  mkdir(args, ctx) {
    const targets = operands(args).filter((a) => !/^\d+$/.test(a)).map(ctx.resolve);
    if (!targets.length) return null;
    const name = targets.length === 1 ? nameOf(targets[0]) : null;
    return minor("mkdir", name ? `Creates the folder ${name}` : targets.length > 1 ? "Creates folders" : "Creates a folder");
  },
  touch(args, ctx) {
    const targets = operands(args);
    const name = targets.length === 1 ? nameOf(ctx.resolve(targets[0])) : null;
    return targets.length ? minor("write", name ? `Creates the file ${name} if it is not there` : "Creates a file if it is not there") : null;
  },
  mv(args, ctx) {
    const targets = operands(args).map(ctx.resolve);
    const [from, to] = [nameOf(targets[0] ?? ""), nameOf(targets[1] ?? "")];
    return targets.length === 2 && from && to ? clause("write", `Moves or renames ${from} to ${to}`) : null;
  },
  cp(args, ctx) {
    const targets = operands(args).map(ctx.resolve);
    const [from, to] = [nameOf(targets[0] ?? ""), nameOf(targets[1] ?? "")];
    if (targets.length !== 2 || !from || !to) return null;
    return clause("write", from === to ? `Copies ${from}` : `Copies ${from} to ${to}`);
  },
  chmod(args, ctx) {
    const rest = args.filter((a) => !/^-[a-zA-Z]+$/.test(a) || /^-[rwx]+$/.test(a));
    const [mode, ...targets] = rest;
    // "chmod 777" with no file is a mistake that shows up in real scripts.
    if (!mode || !targets.length) return null;
    const what = targets.length === 1 ? targetPhrase(targets[0], ctx) ?? (targets[0] === "*" ? "every file here" : /[$`]/.test(targets[0]) ? "a file" : null) : "several files";
    if (!what) return null;
    if (/^[ugoa]*\+[rwst]*x/.test(mode) || /^0?[0-7]*[1357][0-7]*$/.test(mode)) {
      return clause("chmod", `Makes ${what} executable, so ${/^(?:several|every)/.test(what) ? "they" : "it"} can be run`, { about: basename(targets[0]), it: "makes it executable" });
    }
    if (/^(?:go|og)[=-]/.test(mode) || /^0?[46]00$/.test(mode)) return minor("perms", `Makes ${what} private to its owner`);
    return minor("perms", `Changes who may use ${what}`);
  },
  chown: () => minor("perms", "Changes who owns a file"),
  chattr(args, ctx) {
    const mode = args.find((a) => /^[-+=][a-zA-Z]+$/.test(a) && a !== "-R" && a !== "-V" && a !== "-f");
    const targets = args.filter((a) => !/^[-+=]/.test(a));
    if (!mode || !targets.length || !/[ia]/.test(mode)) return null;
    const what = (targets.length === 1 && nameOf(ctx.resolve(targets[0]))) || (targets.length > 1 ? "several files" : "a file");
    return mode[0] === "-"
      ? clause("unlock", `Removes the lock that stops ${what} being changed`)
      : clause("lock", `Locks ${what} so it cannot be changed or deleted`);
  },
  rm(args, ctx) {
    const targets = operands(args);
    if (!targets.length) return null;
    const resolved = targets.map(ctx.resolve);
    if (resolved.every((t) => t === "$0" || ctx.isSelf(t))) return clause("delete", OWN_SCRIPT);
    if (resolved.every((t) => /^\/var\/log\b/.test(t) || /(?:wtmp|btmp|lastlog)$/.test(t))) return clause("logs", "Deletes system logs");
    if (resolved.every((t) => /_history$/.test(t))) return clause("history", "Deletes the command history");
    if (resolved.length === 1 && /^(?:\.\/)?\*$/.test(resolved[0])) return clause("delete", "Deletes everything in the current folder");
    if (resolved.length === 1 && /^\/\*?$/.test(resolved[0])) return clause("delete", "Tries to delete everything on the disk");
    if (targets.length > 2) return clause("delete", `Deletes ${targets.length} files or folders`);
    const ran = targets.every((t) => ctx.ran.has(t) || ctx.ran.has(basename(t)));
    const names = targets.map((t) => targetPhrase(t, ctx) ?? (/[*?]/.test(t) && !/[$`]/.test(ctx.resolve(t)) ? `files matching ${basename(t)}` : null));
    if (names.some((n) => !n)) return clause("delete", targets.length === 1 ? "Deletes a file" : "Deletes files");
    return clause("delete", `Deletes ${list(names)}${ran ? " after running it" : ""}`, {
      own: ran || targets.some((t) => ctx.fetched.has(t) || ctx.fetched.has(basename(t))),
      ...(targets.length === 1 && { about: basename(targets[0]), it: "deletes it" }),
    });
  },
  shred: () => clause("delete", "Overwrites a file so it cannot be recovered"),

  pkill: (args) => killClause(args),
  killall: (args) => killClause(args),
  kill: (args) => (args.length && !args.includes("-0") && !args.includes("-l") ? clause("kill", "Stops a running program") : null),
  nohup: () => null,
  sleep(args) {
    return /^\d+(?:\.\d+)?s?$/.test(args[0] ?? "") ? minor("wait", `Waits ${parseFloat(args[0])} ${parseFloat(args[0]) === 1 ? "second" : "seconds"}`) : null;
  },

  wget: (args, ctx) => fetchClause("wget", args, ctx),
  curl: (args, ctx) => fetchClause("curl", args, ctx),
  tftp(args, ctx) {
    const host = args.find((a) => HOSTISH.test(a) && !/\.(?:sh|py|pl)$/.test(a));
    if (!host || !args.some((a) => a === "-g" || a === "get" || a === "-gr" || a === "-gl")) return null;
    const at = args.findIndex((a) => a === "get" || a === "-r" || a === "-gr" || a === "-l");
    return downloadClause(host, args[at + 1], args[at + 1], ctx, " over TFTP");
  },
  ftpget(args, ctx) {
    const at = args.findIndex((a) => HOSTISH.test(a) && !/\.(?:sh|py|pl)$/.test(a));
    return at === -1 ? null : downloadClause(args[at], args[at + 1], args[at + 1], ctx, " over FTP");
  },
  scp(args) {
    if (/t/.test(flagsOf(args))) return clause("receive", "Receives a file sent over the SSH connection");
    if (/f/.test(flagsOf(args))) return clause("send", "Sends a file back over the SSH connection");
    return null;
  },
  apt: (args) => packageClause(args),
  "apt-get": (args) => packageClause(args),
  yum: (args) => packageClause(args),
  dnf: (args) => packageClause(args),
  apk: (args) => packageClause(args),
  opkg: (args) => packageClause(args),
  pacman: () => null,

  crontab(args) {
    const f = flagsOf(args);
    if (/l/.test(f)) return clause("cron-list", "Lists the scheduled tasks");
    if (/r/.test(f)) return clause("cron", "Deletes all scheduled tasks");
    if (/e/.test(f)) return null;
    return operands(args).length ? clause("cron", "Replaces the scheduled tasks") : null;
  },
  passwd(args) {
    const user = operands(args)[0];
    if (/[ldS]/.test(flagsOf(args))) return null;
    return clause("password", user && /^[\w.-]+$/.test(user) ? `Changes the password of the ${user} account` : "Changes the password of the account it is logged in as");
  },
  useradd: (args) => accountClause(args),
  adduser: (args) => accountClause(args),
  userdel(args) {
    const user = operands(args).at(-1);
    return user ? clause("account-change", `Deletes the account ${user}`) : null;
  },
  usermod(args) {
    const user = operands(args).at(-1);
    return user && args.some((a) => /^(?:sudo|wheel|root)$/.test(a)) && /G/.test(flagsOf(args))
      ? clause("account-change", `Gives the ${user} account administrator rights`)
      : null;
  },
  iptables(args) {
    if (args.some((a) => a === "-F" || a === "--flush")) return clause("firewall", "Clears the firewall rules");
    if (args.some((a) => /^-(?:A|I|D|P|X)$/.test(a))) return clause("firewall", "Changes the firewall rules");
    return args.some((a) => /^-[a-zA-Z]*[LS]/.test(a)) ? clause("network", "Lists the firewall rules") : null;
  },
  ufw: (args) => (args.includes("disable") ? clause("firewall", "Turns off the firewall") : null),
  setenforce: (args) => (args[0] === "0" ? clause("firewall", "Turns off SELinux, a layer of system protection") : null),
  systemctl(args) {
    const [verb, unit] = operands(args);
    const word = { stop: "Stops", disable: "Turns off", mask: "Blocks", start: "Starts", enable: "Sets to start at boot:", restart: "Restarts" }[verb];
    if (!word || !unit || operands(args).length > 2) return null;
    const name = nameOf(unit.replace(/\.service$/, ""));
    if (!name) return null;
    return verb === "enable"
      ? clause("service", `Sets the ${name} service to start at boot`)
      : clause(verb === "start" || verb === "restart" ? "service" : "stop-service", `${word} the ${name} service`);
  },
  service(args) {
    const [name, verb] = args;
    const word = { stop: "Stops", start: "Starts", restart: "Restarts" }[verb];
    return word && nameOf(name) ? clause(verb === "stop" ? "stop-service" : "service", `${word} the ${name} service`) : null;
  },
  sysctl: (args) => (args.some((a) => /vm\.nr_hugepages/.test(a)) ? clause("config", "Reserves large blocks of memory (huge pages)") : null),
  ulimit: (args) => (args[0] === "-n" && args[1] ? minor("config", "Sets how many files it may have open at once") : null),
  modprobe: () => null,
  unset(args) {
    return args.includes("HISTFILE") ? clause("history", "Turns off the command history for this session") : null;
  },
  export(args, ctx) {
    let found = null;
    for (const a of args) found = assignment(a, ctx) ?? found;
    return found;
  },
  exit: (args, ctx) => (ctx.topLevel ? minor("exit", "Logs out") : null),
  logout: (args, ctx) => (ctx.topLevel ? minor("exit", "Logs out") : null),
  "/ip"(args) {
    return args.join(" ") === "cloud print" ? clause("system", "A command for MikroTik routers: asks for the router's cloud address") : null;
  },
};

const VERSION_NAMES = { ssh: "SSH", python: "Python", python3: "Python", python2: "Python", perl: "Perl", gcc: "the C compiler", bash: "the shell", php: "PHP", java: "Java", docker: "Docker", node: "Node.js", openssl: "OpenSSL" };

function testClause(args, ctx) {
  const [flag, target] = args[0] === "!" ? args.slice(1) : args;
  if (args.filter((a) => a !== "!").length !== 2 || !target) return null;
  const resolved = ctx.resolve(target);
  if (/[$`]/.test(resolved)) return null;
  const path = resolved === "." ? "the current folder" : resolved;
  if (/^-[efsrd]$/.test(flag)) return clause("check", `Checks whether ${path} exists`);
  if (flag === "-w") return clause("check", `Checks whether it can write to ${path}`);
  if (flag === "-x") return clause("check", `Checks whether it can run ${path}`);
  return null;
}

function killClause(args) {
  const name = args.filter((a) => !a.startsWith("-")).at(-1);
  if (!name) return null;
  return clause("kill", nameOf(name) ? `Stops any running program called ${nameOf(name)}` : "Stops running programs");
}

function accountClause(args) {
  const user = operands(args).at(-1);
  return user && /^[a-z_][\w.-]{0,31}$/i.test(user) ? clause("account-change", `Creates the account ${user}`, { name: user }) : null;
}

function packageClause(args) {
  const [verb, ...names] = operands(args);
  if (verb === "update") return clause("packages", "Updates the list of available software");
  if (verb === "upgrade") return clause("packages", "Updates the installed software");
  if (!/^(?:install|add)$/.test(verb ?? "") || !names.length) return null;
  const clean = names.filter((n) => /^[\w.+-]+$/.test(n));
  if (clean.length !== names.length) return null;
  return clause("packages", `Installs ${names.length > 3 ? `${names.length} software packages` : list(names)}`);
}

function downloadClause(host, file, savedAs, ctx, how = "") {
  const name = nameOf(ctx.resolve(file ?? ""));
  if (savedAs) {
    ctx.fetched.set(savedAs, true);
    ctx.fetched.set(basename(savedAs), true);
  }
  return clause("download", `Downloads ${name ?? "a file"}${host ? ` from ${host}` : ""}${how}`, { host, name, about: savedAs && basename(savedAs) });
}

// Options of wget and curl whose next word is a value, not an address.
const VALUE_FLAGS = {
  wget: /^-(?:[a-zA-Z]*[OPTtUoaiewQ]|-(?:timeout|tries|user-agent|header|output-document|directory-prefix|post-data|user|password))$/,
  curl: /^-(?:[a-zA-Z]*[omHAuxTFdXeCKwbcr]|-(?:max-time|connect-timeout|output|header|user-agent|data(?:-binary|-raw|-urlencode)?|retry|request|user|proxy|form|upload-file|write-out|retry-delay))$/,
};
const ADDRESS_SERVICES = /^(?:.*\.)?(?:ipinfo\.io|ifconfig\.(?:me|co|io)|ipify\.org|icanhazip\.com|ident\.me|ip\.sb|ip-api\.com|checkip\.amazonaws\.com|ipecho\.net|myip\.\w+)$/i;

function fetchClause(tool, args, ctx) {
  const valued = VALUE_FLAGS[tool];
  const urls = [];
  let output = null;
  let sends = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (tool === "curl" && /^(?:-[a-zA-Z]*[dFT]|--data.*|--form|--upload-file)$/.test(a)) sends = true;
    if (tool === "wget" && /^--post-(?:data|file)/.test(a)) sends = true;
    // -O joined to its value: "-O-", "-O/tmp/x".
    const joined = tool === "wget" ? a.match(/^-[a-zA-Z]*O(.+)$/) : a.match(/^-o(.+)$/);
    if (joined) output = joined[1];
    else if (valued.test(a)) {
      if (/^-[a-zA-Z]*[Oo]$|^--output/.test(a) && !(tool === "wget" && /o$/.test(a))) output = args[i + 1] ?? null;
      i++;
    } else if (!a.startsWith("-")) urls.push(a);
  }
  if (!urls.length) return null;
  const parsed = urls.map((u) => parseUrl(ctx.resolve(u)));
  if (parsed.some((p) => !p)) return null;
  const { host, file } = parsed[0];

  if (sends) return clause("send", host ? `Sends data to ${host}` : "Sends data to another server");
  if (host && ADDRESS_SERVICES.test(host)) return clause("network", `Asks ${host} for this machine's public address`);
  if (output === "/dev/null") return clause("network", host ? `Checks whether it can reach ${host}` : "Checks whether it can reach a server");

  const toScreen = tool === "curl" ? !output && !/O/.test(flagsOf(args)) && !args.includes("--remote-name") : output === "-";
  if (toScreen && !ctx.redirected) {
    return clause("fetch", `Fetches ${file ? `${file} ` : "a page "}from ${host ?? "a server"}`, { host, name: file, toScreen: true });
  }
  if (urls.length > 1) return clause("download", `Downloads ${urls.length} files${host ? ` from ${host}` : ""}`, { host, count: urls.length });
  const saved = output && output !== "-" ? output : ctx.redirected || urls[0].split(/[?#]/)[0];
  const text = downloadClause(host, file ?? undefined, saved, ctx);
  // "wget $URL -O loader.sh": the saved name is the one that turns up later.
  const savedName = output && nameOf(ctx.resolve(output));
  if (!text.name && savedName) return clause("download", `Downloads a file${host ? ` from ${host}` : ""} and saves it as ${savedName}`, { ...text, name: savedName });
  return text;
}

/** NAME=value: remembered for later steps, explained only when it matters. */
function assignment(word, ctx) {
  const m = word.match(/^([A-Za-z_]\w*)=([\s\S]*)$/);
  if (!m) return null;
  const [, name, raw] = m;
  const inner = commandIn(raw);
  if (inner !== null) {
    if (/\$0\b/.test(inner)) ctx.self.add(`$${name}`);
    ctx.vars.delete(name);
    ctx.answers.add(name);
    // A command that calls one of the script's own functions explains nothing.
    const found = explainClauses(inner, ctx.nested());
    return found?.length === 1 && !found[0].minor ? found[0] : null;
  }
  if (name === "PATH") return minor("config", "Sets where the shell looks for programs");
  if (name === "HISTFILE" && (raw === "" || raw === "/dev/null")) return clause("history", "Turns off the command history for this session");
  if (/^HIST(?:FILE)?SIZE$/.test(name) && raw === "0") return clause("history", "Turns off the command history for this session");
  if (raw.length <= 300) ctx.vars.set(name, ctx.resolve(raw));
  return null;
}

/** "$(uname -m)" or "`uname -m`" -> "uname -m"; anything else -> null. */
function commandIn(text) {
  if (text.startsWith("$(") && !text.startsWith("$((") && closingParen(text, 1) === text.length) return text.slice(2, -1);
  if (/^`[^`]+`$/.test(text)) return text.slice(1, -1);
  return null;
}

/* ------------------------------------------------------------------------ */
/* Commands, pipelines, steps                                                */
/* ------------------------------------------------------------------------ */

const WRAPPERS = new Set(["nohup", "busybox", "toybox", "exec", "command", "builtin", "setsid", "time", "ionice", "stdbuf"]);
const KEYWORDS = /^(?:then|do|else|\{|!|if|elif|while|until)$/;
const CONDITIONS = /^(?:if|elif|while|until)$/;

const programOf = (word) => {
  // "/bin/./uname" is uname, but "./uname" is whatever file is called that.
  const m = word.match(/^(?:\/usr(?:\/local)?)?\/s?bin\/(?:\.\/)?([\w.+[-]+)$/);
  return m ? m[1] : word;
};

const runsFile = (word) => /^(?:\.\.?\/|\/(?:tmp|dev\/shm|var|root|home|run|mnt|opt|etc|data|usr\/lib|usr\/share)\/|~\/|\$HOME\/).+/.test(word);

function runClause(path, ctx, how = "") {
  const what = targetPhrase(path.replace(/^\.\//, ""), ctx) ?? targetPhrase(path, ctx);
  ctx.ran.add(path);
  ctx.ran.add(basename(path));
  const own = ctx.fetched.has(path) || ctx.fetched.has(basename(path));
  return clause("run", `Runs ${what ?? "a program"}${how}`, { name: nameOf(ctx.resolve(path)), own, about: basename(path), it: `runs it${how}` });
}

/** One program with its arguments, no pipes. `input` is what is piped in. */
function explainCommand(cmd, ctx) {
  let words = cmd.words;
  // Assignments before the command, or on their own.
  let assigned = null;
  while (words.length && /^[A-Za-z_]\w*=/.test(words[0])) {
    assigned = assignment(words[0], ctx) ?? assigned;
    words = words.slice(1);
  }
  if (!words.length) {
    if (cmd.writes.length === 1 && cmd.hadWords === false) return writeClause(null, cmd.writes[0], ctx);
    return assigned ?? (cmd.hadWords ? "quiet" : null);
  }

  let viaSudo = "";
  for (;;) {
    const head = programOf(words[0]);
    if (head === "sudo") {
      words = words.slice(1);
      while (words.length && words[0].startsWith("-")) words = words.slice(/^-[ug]$/.test(words[0]) ? 2 : 1);
      if (!words.length) return null;
      viaSudo = " as administrator";
    } else if (head === "timeout" || head === "nice") {
      words = words.slice(1);
      while (words.length && /^-|^\d+[smh]?$/.test(words[0])) words = words.slice(1);
      if (!words.length) return null;
    } else if (head === "command" && /^-[vV]$/.test(words[1] ?? "")) {
      return RULES.which(words.slice(2), ctx);
    } else if (WRAPPERS.has(head) && words.length > 1) {
      words = words.slice(1);
    } else break;
  }

  const program = programOf(words[0]);
  const args = words.slice(1);

  if (SHELLS.has(program)) {
    const at = args.findIndex((a) => /^-[a-z]*c$/.test(a));
    if (at !== -1) {
      const script = args[at + 1];
      if (!script || ctx.depth >= MAX_DEPTH) return null;
      const found = explainSteps(splitSteps(script), ctx.nested()).flatMap((s) => s.clauses ?? [null]);
      return found.length && found.every(Boolean) ? found : null;
    }
    const file = args.find((a) => !a.startsWith("-"));
    if (file) return runClause(file, ctx, viaSudo);
    if (args.includes("-s")) return clause("shell", "Starts a shell that runs whatever is sent to it");
    return args.length ? null : clause("shell", "Starts another shell");
  }
  if (INTERPRETERS.test(program)) {
    if (/^(?:-V|--version|-v)$/.test(args[0] ?? "")) return versionClause(program);
    const file = args.find((a) => !a.startsWith("-"));
    return file && nameOf(file) && !args.some((a) => /^-[ce]/.test(a)) ? runClause(file, ctx, viaSudo) : null;
  }
  if (VERSION_NAMES[program] && args.length === 1 && /^(?:-V|--version|-v|version)$/.test(args[0])) return versionClause(program);

  if (args.some((a) => /^stratum\+(?:tcp|ssl|tls):\/\//.test(a)) || /^(?:xmrig|minerd|cpuminer)$/.test(basename(program))) {
    return clause("miner", "Starts a cryptocurrency miner");
  }
  if (program === "cat" && args.length === 1 && args[0] === "--help") return clause("tools", "Asks for the help text of cat");
  if (program === "echo" || program === "printf") return echoClause(program, args, cmd, ctx);
  if (program === ":" || program === "true") return "quiet";
  if (program === "type" && args.length) return RULES.which(args, ctx);
  if (FILTERS.has(program) && program !== "cat") return filterClause(program, args, cmd, ctx);
  if (program === "cat" && !operands(args).length && cmd.reads) return RULES.cat([cmd.reads], ctx);
  if (program === "cat" && cmd.writes.length) {
    const to = cmd.writes[0];
    if (operands(args)[0] === "/dev/null") return writeClause(null, to, ctx);
    const from = operands(args).length === 1 && nameOf(ctx.resolve(operands(args)[0]));
    const name = nameOf(ctx.resolve(to.path));
    if (!from || !name || to.append) return writeClause("copy", to, ctx);
    if (ctx.fetched.has(from)) ctx.fetched.set(name, true);
    return clause("write", `Copies ${from} to ${name}`);
  }
  if (program === "cat" && cmd.heredoc) return null;

  if (args.length === 1 && args[0] === "--help") {
    return /^[\w.-]+$/.test(program) ? clause("tools", `Asks for the help text of ${program}`) : null;
  }

  if (Object.hasOwn(RULES, program)) {
    ctx.redirected = cmd.writes.find((w) => w.path !== "/dev/null")?.path ?? null;
    const found = RULES[program](args, ctx);
    ctx.redirected = null;
    return found && viaSudo && !found.minor && !Array.isArray(found) && found.kind === "chmod"
      ? { ...found, text: `${found.text.replace(/, so (?:it|they) can be run/, "")} as administrator` }
      : found;
  }
  if (runsFile(words[0]) || ctx.fetched.has(words[0])) {
    const file = nameOf(ctx.resolve(words[0]));
    // "/usr/lib/x" is only a file somebody put there if it is a hidden one.
    if (!file && !ctx.fetched.has(words[0])) return null;
    return runClause(words[0], ctx, `${viaSudo}${cmd.background ? " in the background" : ""}`);
  }
  return null;
}

const versionClause = (program) => clause("tools", `Asks which version of ${VERSION_NAMES[program] ?? program} is installed`);

/** What writing to a file means, by which file it is. */
function writeClause(what, target, ctx) {
  const path = ctx.resolve(target.path);
  if (path === "/dev/null") return "quiet";
  const dev = path.match(/^\/dev\/(?:tcp|udp)\/([^/]+)\/(\d+)$/);
  if (dev) return HOSTISH.test(dev[1]) ? clause("network", `Opens a connection to ${dev[1]}, port ${dev[2]}`) : null;
  const name = nameOf(path);
  const empties = what === null;
  if (empties && target.append) return "quiet";
  if (/_history$/.test(path) && empties) return clause("history", "Clears the command history");
  if (/^\/var\/log\//.test(path) && empties) return clause("logs", "Empties a system log");
  if (/^\/etc\/hosts\.deny$/.test(path) && empties) return clause("config", "Empties hosts.deny, the list of blocked addresses");
  if (empties) return clause("write", name ? `Empties the file ${name}` : "Empties a file");
  if (what === "copy") return clause("write", name ? `Writes to the file ${name}` : "Writes to a file");
  return null;
}

function echoClause(program, args, cmd, ctx) {
  const escapes = program === "printf" || args.some((a) => /^-[neE]*e[neE]*$/.test(a));
  let words = args;
  while (words.length && /^-[neE]+$/.test(words[0])) words = words.slice(1);
  const raw = words.join(" ");
  const text = (escapes ? decodeEscapes(raw) : raw).trim();
  const encoded = escapes && /\\(?:x[0-9a-f]{2}|[0-7]{3})/i.test(raw);
  const target = cmd.writes.find((w) => w.path !== "/dev/null");

  if (!target) {
    if (cmd.writes.length) return "quiet"; // echo into /dev/null
    if (!text) return "quiet";
    if (/[A-Za-z0-9+/]{60,}/.test(text)) return minor("print", "Prints a long block of encoded data");
    if (commandIn(raw) !== null && ctx.depth < MAX_DEPTH) {
      const found = explainClauses(commandIn(raw), ctx.nested());
      return found?.length === 1 ? found[0] : null;
    }
    if (/^\$[A-Z_]+$/.test(raw)) return minor("print", raw === "$HOME" ? "Asks where the home folder is" : `Prints the setting ${raw.slice(1)}`);
    // "echo UNAME:$uname", after uname=$(uname -a), hands the answer back.
    const saved = raw.match(/^[\w ]*[:=]?\s*\$\{?([a-z_]\w*)\}?$/i)?.[1];
    if (saved && ctx.answers.has(saved)) return minor("print", `Prints the answer it saved as ${quoted(saved)}`);
    // Quoting an unexpanded $variable would show something it does not print.
    // Bots sign their work in escapes, and not every signature is fit to quote.
    if (encoded && !/^(?:ok|auth_ok|test|hello|done|ready|success)\b/i.test(text)) return minor("print", "Prints a word written as character codes");
    if (/[$`]/.test(text) || (program === "printf" && /%/.test(text)) || text.length > 60 || !isPlain(text)) return minor("print", "Prints a line of text");
    return minor("print", `Prints ${quoted(text)}${encoded ? ", written as character codes" : ""}`);
  }

  const path = ctx.resolve(target.path);
  if (/authorized_keys/.test(path) && /ssh-(?:rsa|ed25519|dss)|ecdsa-/.test(text)) {
    return clause("key", "Adds an SSH key that lets its holder log in without a password");
  }
  if (/^\/etc\/(?:cron|crontab)|^\/var\/spool\/cron/.test(path)) return clause("cron", "Adds a scheduled task");
  if (path === "/etc/resolv.conf") {
    const dns = text.match(/^nameserver\s+([\d.]+)$/);
    return clause("config", dns ? `Sets the DNS server to ${dns[1]}` : "Changes the DNS settings");
  }
  if (!text) return writeClause(null, target, ctx);
  const special = writeClause("text", target, ctx);
  if (special) return special;
  const name = nameOf(path);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY/.test(text)) return clause("write", `Saves a private key${name ? ` as ${name}` : ""}`);
  if (/[A-Za-z0-9+/]{60,}|(?:\\x[0-9a-f]{2}){12,}/i.test(raw)) return clause("write", `Writes a block of encoded data${name ? ` to ${name}` : " to a file"}`);
  return clause("write", `Writes text to ${name ? `the file ${name}` : "a file"}`);
}

/** grep, head, wc… reading a file themselves rather than from a pipe. */
function filterClause(program, args, cmd, ctx) {
  const known = (p) => READS.some(([re]) => re.test(p));
  const paths = [cmd.reads, ...operands(args)].filter(Boolean).map(ctx.resolve);
  const path = paths.find(known);
  // Reading one known file among others is not the whole story.
  if (!path || paths.some((p) => p.includes("/") && !known(p)) || paths.filter(known).length > 1) return null;
  if (program === "sed" && /i/.test(flagsOf(args))) return null;
  // How many bytes a file has is not what the file says.
  if (program === "wc" && /[cm]/.test(flagsOf(args))) return null;
  return narrow(RULES.cat([path], ctx), path, [{ program, args }]);
}

/** Refines "reads the processor details" by what it is filtered down to. */
function narrow(source, path, filters) {
  if (!source || !path) return source;
  const text = filters.map((f) => [f.program, ...f.args].join(" ")).join(" | ");
  if (path === "/proc/cpuinfo") {
    if (/\bwc -l|grep (?:-\w+ )*-\w*c/.test(text)) return clause("hardware", "Counts the processor cores");
    if (/model|name|hardware/i.test(text)) return clause("hardware", "Asks which processor the machine has");
    return clause("hardware", source.text);
  }
  if (path === "/etc/passwd" && /\bwc -l/.test(text)) return clause("read", "Counts the user accounts");
  return source;
}

/** a | b | c */
function explainPipeline(cmds, ctx) {
  if (cmds.length === 1) return explainCommand(cmds[0], ctx);
  const [first, ...rest] = cmds;
  const last = rest.at(-1);
  const strip = (words) => {
    let w = words;
    while (w.length && (WRAPPERS.has(programOf(w[0])) || programOf(w[0]) === "sudo" || /^-[SnEH]+$/.test(w[0]))) w = w.slice(1);
    return w;
  };
  const lastWords = strip(last.words);
  const lastProgram = programOf(lastWords[0] ?? "");
  const firstProgram = programOf(strip(first.words)[0] ?? "");
  const decodes = rest.some((c) => programOf(c.words[0] ?? "") === "base64" && c.words.some((w) => /^(?:-d|-D|--decode)$/.test(w)));

  // echo '1234' | sudo -S chmod +x f: the password is typed for sudo.
  if (firstProgram === "echo" && rest.length === 1 && programOf(last.words[0] ?? "") === "sudo" && last.words.some((w) => /^-[nEHk]*S/.test(w))) {
    const found = explainCommand(last, ctx);
    const only = Array.isArray(found) ? (found.length === 1 ? found[0] : null) : found;
    const password = first.words.slice(1).join(" ");
    if (!only || only === "quiet") return null;
    const base = only.text.replace(/, so (?:it|they) can be run/, "").replace(/,? as administrator$/, "");
    const given = isPlain(password) && password.length <= 30 && !password.includes("$") ? `the password ${quoted(password)}` : "a password";
    return { ...only, it: undefined, text: `${base} as administrator, giving ${given}` };
  }

  if (lastProgram === "chpasswd" || lastProgram === "passwd") {
    if (firstProgram !== "echo" && firstProgram !== "printf") return null;
    const text = first.words.slice(1).filter((w) => !/^-[neE]+$/.test(w)).join(" ");
    const named = lastProgram === "chpasswd" ? text.match(/^([a-z_][\w.-]*):/i)?.[1] : lastWords.slice(1).find((w) => /^[a-z_]/i.test(w));
    return clause("password", named ? `Sets a new password for the ${named} account` : "Sets a new password for the account it is logged in as");
  }

  if (SHELLS.has(lastProgram) && !lastWords.slice(1).some((a) => !a.startsWith("-"))) {
    if (decodes) return clause("run", "Decodes an encoded script and runs it");
    const source = explainCommand(first, ctx);
    if (source?.kind === "fetch" && rest.length === 1) {
      return [
        clause("download", `Downloads ${source.name ?? "a script"}${source.host ? ` from ${source.host}` : ""}`, { host: source.host, name: source.name }),
        clause("run", "Runs it straight away", { own: true }),
      ];
    }
    return null;
  }

  if (lastProgram === "crontab" && lastWords.includes("-")) return clause("cron", "Replaces the scheduled tasks");
  if (decodes && lastProgram === "base64") {
    const to = last.writes.find((w) => w.path !== "/dev/null");
    const name = to && nameOf(ctx.resolve(to.path));
    return clause("write", to ? `Decodes encoded data${name ? ` into the file ${name}` : " into a file"}` : "Decodes a piece of encoded text");
  }

  // Everything after the first only trims the output: say what is asked.
  if (!rest.every((c) => FILTERS.has(programOf(c.words[0] ?? "")))) return null;
  const to = rest.flatMap((c) => c.writes).find((w) => w.path !== "/dev/null");
  if (to) return null;
  if (rest.some((c) => programOf(c.words[0]) === "xargs" && c.words.length > 1)) return null;
  const source = explainCommand(first, ctx);
  if (!source || source === "quiet" || Array.isArray(source)) return source;
  const filters = rest.map((c) => ({ program: programOf(c.words[0]), args: c.words.slice(1) }));

  if (source.kind === "processes") {
    const grep = filters.find((f) => /^[ef]?grep$/.test(f.program) && !/v/.test(flagsOf(f.args)));
    // "[Mm]iner" is the idiom that keeps grep from finding itself.
    const name = operands(grep?.args ?? [])[0]?.replace(/\[(\w)(\w)?\]/g, (_, a, b) => (b ?? a).toLowerCase());
    if (name && /^[\w.-]+$/.test(name)) return clause(/miner|xmrig/i.test(name) ? "miner-check" : "processes", `Checks whether a program with ${quoted(name)} in its name is running`);
  }
  const words = strip(first.words);
  const path = firstProgram === "cat" ? operands(words.slice(1))[0] : [first.reads, ...operands(words.slice(1))].find((p) => p && READS.some(([re]) => re.test(p)));
  if (source.kind === "fetch") return source;
  return narrow(source, path && ctx.resolve(path), filters);
}

/** Tokens -> [{ op, pipeline }], with brackets flattened. Null if unclear. */
function parse(step) {
  const { tokens, unterminated } = lex(step);
  if (unterminated) return null;
  const fresh = () => ({ words: [], writes: [], reads: null, heredoc: false, background: false, hadWords: false });
  const items = [];
  let op = null;
  let pipeline = [fresh()];
  const close = (next) => {
    const cmds = pipeline.filter((c) => c.words.length || c.writes.length);
    if (cmds.length) items.push({ op, cmds });
    if (cmds.length || next !== "&") op = next;
    pipeline = [fresh()];
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const cmd = pipeline[pipeline.length - 1];
    if (t.type === "word") {
      // {echo,abc} is "echo abc" written without a space.
      const braces = t.parts.length === 1 && !t.parts[0].quote && t.parts[0].text.match(/^\{([^{}]+,[^{}]+)\}$/);
      cmd.words.push(...(braces ? braces[1].split(",") : [wordText(t)]));
      cmd.hadWords = true;
    } else if (t.op === "|" || t.op === "|&") pipeline.push(fresh());
    else if (t.op === "&&" || t.op === "||" || t.op === ";") close(t.op);
    else if (t.op === "&") {
      cmd.background = true;
      close("&");
    } else if (t.op === "(" || t.op === ")") {
      // "f() {" defines a function, "(a && b)" only groups.
      if (t.op === "(" && cmd.words.length) return null;
    } else if (/^[<>&]/.test(t.op)) {
      const next = tokens[i + 1];
      if (next?.type !== "word") continue;
      i++;
      const path = wordText(next);
      if (t.op === "<<" || t.op === "<<-" || t.op === "<<<") cmd.heredoc = true;
      else if (t.op === "<") cmd.reads = path;
      else if (t.op === "<>") cmd.writes.push({ path, append: false });
      else if (t.op === ">&" || t.op === "<&") continue;
      else {
        // Cowrie logs "2>/dev/null" as "2 > /dev/null", which would otherwise
        // read as an argument "2".
        if (t.fd === null && cmd.words.length > 1 && cmd.words.at(-1) === "2") cmd.words.pop();
        else if (t.fd !== 2) cmd.writes.push({ path, append: t.op.endsWith(">>") });
      }
    } else return null;
  }
  close(null);
  return items;
}

/** What one step does, as clauses, or null when any of it is unclear. */
function explainClauses(step, ctx) {
  if (ctx.depth > MAX_DEPTH || step.length > MAX_STEP_CHARS) return null;
  const items = parse(step);
  if (!items?.length) return null;

  const clauses = [];
  let fallback = false; // inside "|| try the same thing another way"
  let understood = false;
  for (const { op, cmds } of items) {
    // "then wget …", "do chmod …": the keyword is not the command.
    let condition = false;
    while (KEYWORDS.test(cmds[0].words[0] ?? "")) {
      condition ||= CONDITIONS.test(cmds[0].words[0]);
      cmds[0].words.shift();
    }
    if (!cmds[0].words.length && !cmds[0].writes.length) continue;
    const result = explainPipeline(cmds, ctx);
    if (result === null) return null;
    understood = true;
    if (result === "quiet") continue;
    const found = Array.isArray(result) ? result : [result];
    if (condition && found.some((c) => c.kind !== "check" && c.kind !== "tools")) return null;
    if (op === "||") {
      // "|| echo failed" and "|| exit" are bookkeeping. "wget || curl" is one
      // download tried two ways. Anything else is a branch, and which side
      // ran is not something the text shows.
      if (found.every((c) => c.kind === "print" || c.kind === "exit")) continue;
      const asking = [...clauses, ...found].every((c) => LOOKING.has(c.kind));
      if (!clauses.length || !(asking || found.every((c) => clauses.some((d) => d.kind === c.kind)))) return null;
      const last = clauses[clauses.length - 1];
      if (found[0].kind === "cd" && last.kind === "cd" && !last.either) {
        last.text = `${last.text.replace(/,.*$/, "")}, or another folder if that fails`;
        last.either = true;
      }
      fallback = true;
      continue;
    }
    if (fallback && found.every((c) => clauses.some((d) => d.kind === c.kind))) continue;
    fallback = false;
    clauses.push(...found.map((c) => ({ ...c })));
  }
  return clauses.length || understood ? clauses : null;
}

/** Distinct by wording, in order. */
const distinct = (clauses) => clauses.filter((c, i) => clauses.findIndex((d) => d.text === c.text) === i);

/**
 * A dropper for eight processor types is the same four steps eight times.
 * Folded into "downloads 8 files from x, makes them executable, runs them".
 */
function foldByKind(clauses) {
  const groups = new Map();
  for (const c of clauses) {
    const kind = LOOKING.has(c.kind) ? "look" : c.kind;
    groups.set(kind, [...(groups.get(kind) ?? []), c]);
  }
  const fetched = new Set((groups.get("download") ?? []).map((c) => c.about ?? c.text)).size;
  return [...groups].map(([kind, found]) => {
    if (found.length === 1) return found[0];
    if (kind === "look") return clause("look", "Collects details about the machine");
    const files = new Set(found.map((c) => c.about ?? c.text)).size;
    if (files === 1) return found[0];
    if (kind === "download") {
      const hosts = new Set(found.map((c) => c.host));
      const from = hosts.size > 1 ? ` from ${hosts.size} servers` : found[0].host ? ` from ${found[0].host}` : "";
      return clause(kind, `Downloads ${files} files${from}`);
    }
    const them = fetched > 1 && files >= fetched ? "them" : fetched > 1 ? "some of them" : `${files} files`;
    if (kind === "chmod") return clause(kind, `Makes ${them} executable`);
    if (kind === "run") return clause(kind, `Runs ${them === `${files} files` ? `${files} programs` : them}`);
    if (kind === "delete") return clause(kind, them === "them" ? "Deletes them" : "Deletes files");
    return found[0];
  });
}

/** "Downloads x from y, makes it executable, then runs it." */
function sentence(clauses, max = 3) {
  let kept = distinct(clauses);
  // A step that does something should not open with "Moves to /tmp".
  if (kept.some((c) => !c.minor)) kept = kept.filter((c) => !c.minor);
  if (kept.length > max) kept = foldByKind(kept);
  if (!kept.length) return null;
  const said = kept.map((c, i) => {
    const text = kept.length > 1 ? c.text.replace(/, so (?:it|they) can be run/, "") : c.text;
    if (i === 0) return text;
    return c.it && c.about === kept[i - 1].about ? c.it : lowerFirst(text);
  });
  return said.length === 1 ? said[0] : `${said.slice(0, -1).join(", ")}, then ${said[said.length - 1]}`;
}

/* ------------------------------------------------------------------------ */
/* Sessions                                                                  */
/* ------------------------------------------------------------------------ */

/** What earlier steps established: variables, downloads, programs run. */
function createContext() {
  const ctx = {
    vars: new Map(),
    answers: new Set(),
    self: new Set(),
    fetched: new Map(),
    ran: new Set(),
    redirected: null,
    depth: 0,
    topLevel: false,
    resolve: (text) =>
      String(text).replace(/\$(?:\{(\w+)\}|(\w+))/g, (whole, a, b) => ctx.vars.get(a ?? b) ?? whole),
    isSelf: (text) => ctx.self.has(text.replace(/[{}]/g, "")),
    nested: () => {
      const inner = Object.create(ctx);
      inner.depth = ctx.depth + 1;
      inner.topLevel = false;
      return inner;
    },
  };
  return ctx;
}

// Inside an if or a function, "rm -f $f" may never run, and reads out of
// order. Only these are worth saying there.
const SAID_IN_BRANCH = new Set(["download", "fetch", "run", "key", "password", "account-change", "cron", "miner", "kill", "firewall", "check"]);

const opens = (step) =>
  (/^(?:if|case|for|while|until|select)\b/.test(step) || /^(?:function\s+)?[\w-]+\s*\(\)\s*\{?$/.test(step) || /^(?:function\s+)?[\w-]+\s*\(\)\s*\{/.test(step)) &&
  !/^(?:function\s+)?[\w-]+\s*\(\)\s*\{.*\}$/.test(step);
const closes = (step) => /^(?:fi|esac|done|\})(?:$|[\s)|&>])/.test(step);

const isScript = (steps) => steps.some((s) => s.startsWith("#!") || opens(s));

/**
 * Explains a script's steps in order, carrying what one tells the next.
 *
 * Told as a story, a step inside a condition is left out unless it matters.
 * `everyBranch` keeps them all, for a script shown line by line, where the
 * condition is on the page too. `before` sees each step before it is explained.
 */
function explainSteps(steps, ctx, { everyBranch = false, before = null } = {}) {
  let depth = 0;
  let heredoc = null;
  let outside = null;
  const script = isScript(steps);
  return steps.map((step, i) => {
    // The lines of a here-document are a file's contents, not commands.
    if (heredoc) {
      if (step === heredoc) heredoc = null;
      return { step, clauses: null };
    }
    const doc = step.match(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1/);
    if (doc) heredoc = doc[2];
    const read = before?.(step);

    if (closes(step)) {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && outside) {
        // Whether that branch was taken is unknown, and so is every variable
        // it set: the name of the file fetched next must not come from it.
        for (const [name, value] of ctx.vars) if (outside.get(name) !== value) ctx.vars.delete(name);
        outside = null;
      }
      return { step, clauses: null, read };
    }
    const branch = depth > 0;
    if (opens(step)) {
      if (depth === 0) outside = new Map(ctx.vars);
      depth++;
    }

    ctx.topLevel = ctx.depth === 0 && !script && i === steps.length - 1;
    let clauses = explainClauses(step, ctx);
    if (clauses && branch && !everyBranch && !clauses.every((c) => SAID_IN_BRANCH.has(c.kind))) clauses = null;
    return { step, clauses, read, branch };
  });
}

// True of the line, and no help to anybody reading it.
const SAYS_NOTHING = new Set(["Prints a line of text", "Moves to another folder", "Lists files", "Stops running programs", "Runs a program"]);
const useful = (text) => (text && !SAYS_NOTHING.has(text) ? text : null);

// What a script is for, as opposed to how it goes about it.
const ACTS = new Set([
  // Not "delete": scripts mostly tidy up after themselves with it.
  "download", "fetch", "run", "chmod", "key", "password", "account-change", "cron", "miner", "kill", "firewall",
  "send", "receive", "packages", "scan", "history", "logs", "stop-service", "lock", "unlock",
]);

/**
 * Notes on the steps of one line -> the line's one note.
 *
 * A short line is told step by step. A long one, or one with steps nobody
 * explained, is summed up by what its commands do: "if arch is mips, then for
 * anything else" means nothing with the middle missing.
 */
function joinNotes(pieces) {
  const said = pieces.filter((p) => p.text);
  if (!said.length) return null;
  const partial = pieces.some((p) => !p.text && !p.silent);
  if (partial || said.length > 5) {
    const clauses = said.flatMap((p) => p.clauses ?? []).filter((c) => !c.minor);
    const summed = clauses.length ? sentence(clauses, 4) : null;
    return summed && partial ? `Among other things, ${lowerName(summed)}` : summed;
  }
  if (said.every((p) => p.plain && !p.lead)) return sentence(said.flatMap((p) => p.clauses), 4);
  // "If arch is x86_64, sets …; if so, runs …; otherwise, stops …"
  const note = said
    .map((p, i) => {
      if (i === 0) return p.lead ? `${p.lead}, ${lowerName(p.text)}` : p.text;
      if (p.lead === "") return `, ${lowerName(p.text)}`;
      return p.lead ? `; ${p.lead}, ${lowerName(p.text)}` : `, then ${lowerName(p.text)}`;
    })
    .join("");
  return note[0].toUpperCase() + note.slice(1);
}

const lowerName = (text) => (/^[A-Z][a-z]/.test(text) ? lowerFirst(text) : text);

/**
 * A script line by line, each with a note where there is something certain to
 * say. The notes say what a line does if it runs. Lines that only hold others
 * together (fi, done, a closing bracket) have none.
 *
 * `key` marks the lines that fetch, run, delete or change something: the ones
 * to show while the script is folded.
 *
 * @param {string} command as captured
 * @param {object} [session] from startSession(), to carry on from earlier commands
 * @returns {{ total: number, explained: number,
 *             lines: Array<{ number: number, text: string, note: string|null, key: boolean }> }}
 */
export function explainLines(command, session = startSession()) {
  if (typeof command !== "string" || !command.trim()) return { total: 0, explained: 0, lines: [] };
  // Not a regex: /\n+$/ takes eleven seconds on a hundred thousand newlines.
  let end = command.length;
  while (command[end - 1] === "\n") end--;
  const lines = command
    .slice(0, end)
    .split("\n")
    .map((text, i) => ({ number: i + 1, text: text.replace(/\r$/, ""), note: null, key: false }));

  const shebang = command.match(/^#!\s*(\S+)(?:[ \t]+(\S+))?/);
  const language = shebang && (basename(shebang[1]) === "env" ? shebang[2] ?? "" : basename(shebang[1]));
  if (shebang && !SHELLS.has(language)) {
    // Python under these rules would be read as shell, and mostly wrongly.
    const name = VERSION_NAMES[language.replace(/[\d.]+$/, "")];
    if (name) lines[0].note = `Marks this as a ${name} script`;
    return { total: lines.length, explained: name ? 1 : 0, lines };
  }

  const located = locateSteps(command);
  const steps = located.map((s) => s.step);
  const structure = createStructure({ ...scriptShape(steps), script: isScript(steps) }, session, (text) => explainClauses(text, session.nested()));
  const found = explainSteps(steps, session, { everyBranch: true, before: structure.read });

  // Beside a long script, "Prints “__START__”" repeats the line it stands by.
  const long = lines.length > 5;
  const marker = (clauses) => long && clauses.every((c) => c.kind === "print" && c.text.startsWith("Prints “"));

  const byLine = new Map();
  found.forEach(({ step, clauses, read, branch }, i) => {
    const pieces = byLine.get(located[i].line) ?? [];
    byLine.set(located[i].line, pieces);
    const plain = (own, lead) => {
      const text = own?.length && !marker(own) ? useful(sentence(own)) : null;
      return { text, clauses: text ? own : null, plain: true, lead, silent: Boolean(own && !text) };
    };
    if (step.startsWith("#!")) pieces.push({ text: "Marks this as a shell script" });
    else if (!read) pieces.push(plain(clauses));
    else if (read.silent) pieces.push(read);
    else {
      if (read.text) pieces.push({ text: read.text, clauses: read.rest ? null : clauses });
      if (read.rest) {
        // "x86_64) BIN=a": explained again without what stood before it.
        const again = structure.read(read.rest);
        const own = read.text ? explainClauses(read.rest, session) : clauses;
        const lead = read.lead ?? "";
        pieces.push(again?.text ? { text: again.text, clauses: own, lead } : again?.silent ? again : { ...plain(own, lead), acts: own });
      }
    }
    lines[located[i].line - 1].key ||= [clauses, pieces.at(-1)?.acts].some((c) => c?.some((d) => ACTS.has(d.kind) || (d.kind === "delete" && (!branch || d.text === OWN_SCRIPT))));
  });

  let last = null;
  for (const line of lines) {
    const note = joinNotes(byLine.get(line.number) ?? []);
    // wget on one line and curl for the same file on the next: say it once.
    line.note = note === last ? null : note;
    if (note) last = note;
    line.key &&= note !== null;
  }
  return { total: lines.length, explained: lines.filter((l) => l.note).length, lines };
}

/**
 * One command in order, step by step.
 *
 * @param {string} command as captured
 * @param {object} [session] from startSession(), to carry on from earlier commands
 * @returns {Array<{ step: string, text: string|null, clauses: Array|null }>}
 */
export function explainScript(command, session = startSession()) {
  if (typeof command !== "string" || !command.trim()) return [];
  // Steps recognised by nothing may be megabytes of pasted binary.
  return explainSteps(splitSteps(command), session).map(({ step, clauses }) => ({
    step,
    clauses,
    text: clauses?.length ? sentence(clauses) : null,
  }));
}

/** State carried between the commands of one session. */
export const startSession = createContext;

/** One step on its own: a short explanation, or null when unsure. */
export function explainStep(step) {
  const found = explainScript(step);
  return found.length === 1 ? found[0].text : null;
}

/**
 * A whole command in one sentence, for lists that show it in one piece.
 * When parts of it are not understood, it says so.
 */
export function describeCommand(command, session) {
  const steps = explainScript(command, session);
  const clauses = steps.flatMap((s) => s.clauses ?? []);
  const text = useful(sentence(clauses, 4));
  if (!text) return null;
  // A lone marker or folder change says nothing about a script that does more.
  const partial = steps.some((s) => s.clauses === null && !s.step.startsWith("#"));
  if (partial && clauses.every((c) => c.minor)) return null;
  return partial ? `Among other things, ${lowerFirst(text)}` : text;
}

/* ------------------------------------------------------------------------ */
/* Summary                                                                   */
/* ------------------------------------------------------------------------ */

const DONE = {
  key: () => "added an SSH key that lets its holder log in without a password",
  password: () => "changed an account's password",
  "account-change": (c) => (c[0].name ? `created the account ${c[0].name}` : "changed the user accounts"),
  cron: () => "changed the scheduled tasks",
  kill: () => "stopped running programs",
  history: () => "turned off or cleared the command history",
  logs: () => "deleted system logs",
  firewall: () => "weakened the firewall or system protection",
  "stop-service": () => "stopped system services",
  miner: () => "tried to start a cryptocurrency miner",
  "miner-check": () => "checked for cryptocurrency miners",
  scan: () => "tried to scan other machines",
  packages: () => "tried to install software",
  receive: () => "sent a file over the connection",
  send: () => "sent data to another server",
  download(found) {
    const hosts = [...new Set(found.map((c) => c.host).filter(Boolean))];
    const from = hosts.length === 1 ? ` from ${hosts[0]}` : hosts.length > 1 ? ` from ${hosts.length} servers` : "";
    return `downloaded ${filesIn(found) === 1 ? found[0].name ?? "a file" : "files"}${from}`;
  },
  run(found, groups) {
    // The honeypot hands the file over but never executes it.
    if (groups.has("download") && found.some((c) => c.own)) return `tried to run ${itOrThem(groups)}`;
    const names = [...new Set(found.map((c) => c.name).filter(Boolean))];
    return names.length === 1 ? `tried to run a program called ${names[0]}` : "tried to run programs";
  },
  // Only files it brought or ran itself: "rm -rf nix" before the download
  // clears up after somebody else.
  cleanup(found, groups) {
    const ranIt = groups.get("run")?.some((c) => c.own);
    if (groups.has("download")) return ranIt ? `deleted ${itOrThem(groups)} afterwards` : "deleted what it had downloaded";
    return `deleted ${filesIn(found) === 1 ? "the file" : "the files"} afterwards`;
  },
};

const filesIn = (clauses) => new Set(clauses.map((c) => c.name ?? c.about ?? c.text)).size;
const itOrThem = (groups) => (filesIn(groups.get("download")) === 1 ? "it" : "them");

/**
 * One or two sentences on what a session did, from its events in order.
 * Null when there is nothing it can say.
 *
 * @param {Array<{ command?: string, username?: string }>} events
 */
export function summariseSession(events) {
  if (!events?.length) return null;
  const session = startSession();
  const byKind = new Map();
  let login = null;
  for (const ev of events) {
    if (ev.command) {
      for (const { clauses } of explainScript(ev.command, session)) {
        for (const c of clauses ?? []) {
          const kind = LOOKING.has(c.kind) ? "look" : c.kind === "delete" && c.own ? "cleanup" : c.kind;
          if (!byKind.has(kind)) byKind.set(kind, []);
          byKind.get(kind).push(c);
        }
      }
    } else if (ev.username && byKind.size === 0) login = ev.username;
  }

  const found = [...byKind]
    .map(([kind, clauses]) => ({ kind, text: kind === "look" ? lookText(clauses) : DONE[kind]?.(clauses, byKind) }))
    .filter((a) => a.text);
  // Looking around opens a story well. After the attack it is an afterthought.
  const actions = found.filter((a, i) => a.kind !== "look" || i < 2 || found.length < 4).map((a) => a.text);
  if (!actions.length) return null;
  if (login && /^[\w.@-]{1,32}$/.test(login)) actions.unshift(`logged in as ${login}`);

  if (actions.length <= 4) return `The attacker ${list(actions)}.`;
  // Too much for one sentence: split it where the story turns.
  const shown = actions.slice(0, 7);
  return `The attacker ${list(shown.slice(0, 3))}. It then ${list(shown.slice(3)).replace(" afterwards", "")}.`;
}

function lookText(found) {
  const kinds = new Set(found.map((c) => c.kind));
  if (["system", "hardware"].some((k) => kinds.has(k))) return "looked at what kind of machine it was on";
  if (kinds.has("account") || kinds.has("users")) return "checked which account it had";
  if (kinds.has("processes")) return "looked at what was running";
  if (kinds.has("network")) return "looked at the network";
  return "looked around the file system";
}
