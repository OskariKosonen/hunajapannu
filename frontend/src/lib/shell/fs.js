/**
 * The simulated machine's disk: a Map from absolute path to file or folder.
 *
 * Everything on it is made up. It resembles the small Debian server a bot
 * expects to find, and carries nothing from the real honeypot.
 */

// A visitor can grow the disk with `cat a a a > a`. These keep a session
// smaller than one screenshot however long somebody plays with it.
export const MAX_ENTRIES = 300;
export const MAX_FILE_CHARS = 4000;

const dir = (mode = 0o755, owner = "root") => ({ type: "dir", mode, owner });
const file = (content, mode = 0o644, owner = "root", extra = {}) => ({ type: "file", mode, owner, content, ...extra });
// Programs are listed and can be found with `which`, but have no contents.
const program = (size) => file("", 0o755, "root", { size, binary: true });

const KERNEL = "6.1.0-18-amd64";
export const MACHINE = {
  hostname: "server",
  kernel: KERNEL,
  build: "#1 SMP PREEMPT_DYNAMIC Debian 6.1.76-1 (2024-02-01)",
  arch: "x86_64",
  cpu: "Intel(R) Xeon(R) CPU E5-2650 v4 @ 2.20GHz",
  cores: 2,
};

const cpuinfo = Array.from(
  { length: MACHINE.cores },
  (_, i) => `processor\t: ${i}
vendor_id\t: GenuineIntel
cpu family\t: 6
model\t\t: 79
model name\t: ${MACHINE.cpu}
stepping\t: 1
cpu MHz\t\t: 2199.998
cache size\t: 30720 KB
physical id\t: 0
siblings\t: ${MACHINE.cores}
core id\t\t: ${i}
cpu cores\t: ${MACHINE.cores}
bogomips\t: 4399.99
`
).join("\n");

const BINARIES = [
  "awk", "bash", "busybox", "cat", "chmod", "cp", "crontab", "curl", "cut", "date", "df", "echo", "env", "free",
  "grep", "head", "hostname", "id", "ls", "lscpu", "mkdir", "mount", "mv", "netstat", "nproc", "ps", "pwd", "rm", "sh",
  "sleep", "sort", "tail", "top", "touch", "uname", "uniq", "uptime", "w", "wc", "wget", "which", "who", "whoami",
];

/** The disk of a freshly booted machine, with a home for whoever logs in. */
export function createDisk(user, home) {
  const disk = new Map();
  for (const path of ["/", "/bin", "/boot", "/etc", "/home", "/lib", "/mnt", "/opt", "/proc", "/run", "/sbin", "/srv", "/sys", "/usr", "/usr/bin", "/usr/local", "/usr/local/bin", "/var", "/var/log", "/var/run", "/dev"]) {
    disk.set(path, dir());
  }
  for (const path of ["/tmp", "/var/tmp", "/dev/shm"]) disk.set(path, dir(0o1777));
  disk.set("/root", dir(0o700));
  disk.set("/dev/null", file("", 0o666));
  for (const [i, name] of BINARIES.entries()) disk.set(`/usr/bin/${name}`, program(35_000 + ((i * 7919) % 160_000)));

  disk.set("/etc/hostname", file(`${MACHINE.hostname}\n`));
  disk.set("/etc/hosts", file(`127.0.0.1\tlocalhost\n127.0.1.1\t${MACHINE.hostname}\n`));
  disk.set("/etc/hosts.deny", file("# /etc/hosts.deny: list of hosts that are not allowed to access the system.\n"));
  disk.set("/etc/resolv.conf", file("nameserver 192.0.2.53\n"));
  disk.set("/etc/debian_version", file("12.5\n"));
  disk.set("/etc/issue", file("Debian GNU/Linux 12 \\n \\l\n\n"));
  disk.set(
    "/etc/os-release",
    file('PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nVERSION="12 (bookworm)"\nVERSION_CODENAME=bookworm\nID=debian\n')
  );
  const accounts = [
    "root:x:0:0:root:/root:/bin/bash",
    "daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin",
    "www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin",
    "nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin",
    "sshd:x:104:65534::/run/sshd:/usr/sbin/nologin",
  ];
  if (user !== "root") accounts.push(`${user}:x:1000:1000::${home}:/bin/bash`);
  disk.set("/etc/passwd", file(`${accounts.join("\n")}\n`));
  disk.set("/etc/shadow", file(`${accounts.map((a) => `${a.split(":")[0]}:!:19760:0:99999:7:::`).join("\n")}\n`, 0o640));

  disk.set("/proc/cpuinfo", file(cpuinfo, 0o444));
  disk.set("/proc/version", file(`Linux version ${KERNEL} (debian-kernel@lists.debian.org) ${MACHINE.build}\n`, 0o444));
  disk.set("/proc/meminfo", file("MemTotal:        2030396 kB\nMemFree:          311420 kB\nMemAvailable:    1409808 kB\nBuffers:           68204 kB\nCached:          1041192 kB\nSwapTotal:             0 kB\nSwapFree:              0 kB\n", 0o444));
  disk.set("/proc/loadavg", file("0.03 0.05 0.01 1/118 2214\n", 0o444));
  // Filled in when read: it depends on the clock.
  disk.set("/proc/uptime", file("", 0o444, "root", { live: "uptime" }));

  disk.set("/var/log/auth.log", file("", 0o640));
  disk.set("/var/log/syslog", file("", 0o640));
  if (home !== "/root") disk.set(home, dir(0o755, user));
  disk.set(`${home}/.bashrc`, file("# ~/.bashrc\nexport PS1='\\u@\\h:\\w\\$ '\n", 0o644, user));
  disk.set(`${home}/.ssh`, dir(0o700, user));
  disk.set(`${home}/.ssh/authorized_keys`, file("", 0o600, user));
  return disk;
}

/** "../x" against a folder -> an absolute path without . or .. in it. */
export function resolvePath(path, cwd, home) {
  let full = path;
  if (full === "~" || full.startsWith("~/")) full = home + full.slice(1);
  if (!full.startsWith("/")) full = `${cwd}/${full}`;
  const out = [];
  for (const part of full.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  // /bin is a link to /usr/bin on any current Debian.
  if (out[0] === "bin" && out.length > 1) out.unshift("usr");
  return `/${out.join("/")}`;
}

export const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
export const nameOf = (path) => (path === "/" ? "/" : path.slice(path.lastIndexOf("/") + 1));

/** The names directly inside a folder, sorted. */
export function listDir(disk, path) {
  const prefix = path === "/" ? "/" : `${path}/`;
  const names = [];
  for (const key of disk.keys()) {
    if (key !== "/" && key.startsWith(prefix) && !key.slice(prefix.length).includes("/")) names.push(key.slice(prefix.length));
  }
  return names.sort((a, b) => a.replace(/^\./, "").localeCompare(b.replace(/^\./, "")) || a.localeCompare(b));
}

export function removeTree(disk, path) {
  for (const key of [...disk.keys()]) if (key === path || key.startsWith(`${path}/`)) disk.delete(key);
}

export const sizeOf = (node) => (node.type === "dir" ? 4096 : node.size ?? node.content.length);

/** 0o755 -> "rwxr-xr-x". */
export function modeString(node) {
  const bits = "rwxrwxrwx".split("").map((c, i) => (node.mode & (1 << (8 - i)) ? c : "-"));
  if (node.mode & 0o1000) bits[8] = "t";
  return (node.type === "dir" ? "d" : "-") + bits.join("");
}

export const makeFile = file;
export const makeDir = dir;
