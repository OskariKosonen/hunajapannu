import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { fileMatches, verdictWords } from "../lib/files";
import { fileOf, lifetime, matchesPick, pickText, sharedNames, timeAxis } from "../lib/servers";

const sha = (c) => c.repeat(64);
const FILES = [
  { sha256: sha("a"), first_seen: "2026-10-02T10:00:00Z", size_bytes: 2048, vt_found: true, vt_malicious: 43, vt_undetected: 21, vt_type: "ELF", vt_magic: "ELF 64-bit LSB executable, x86-64", vt_first_submission_date: "2023-03-17T00:00:00Z" },
  { sha256: sha("b"), first_seen: "2026-10-01T10:00:00Z", vt_found: true, vt_malicious: 0, vt_undetected: 60, vt_type: "Shell script", vt_magic: "POSIX shell script" },
  { sha256: sha("c"), first_seen: "2026-09-01T10:00:00Z", vt_found: false },
];
const VERDICTS = { malicious: 1, suspicious: 0, clean: 1, notFound: 1, pending: 0 };
const HOSTS = [
  { host: "35.237.91.38", is_ip: true, country_iso: "US", asn: 15169, org: "GOOGLE-CLOUD-PLATFORM", url_count: 12, attempts: 120,
    first_seen: "2026-07-01T00:00:00Z", last_seen: "2026-09-03T00:00:00Z",
    urls: ["http://35.237.91.38/loader.sh", "http://35.237.91.38/arm7"] },
  { host: "evil.example", is_ip: false, country_iso: null, asn: null, org: null, url_count: 2, attempts: 1,
    first_seen: "2026-08-01T01:00:00Z", last_seen: "2026-08-01T09:00:00Z",
    urls: ["http://evil.example/x/loader.sh", "http://evil.example/arm7"] },
  { host: "5.6.7.8", is_ip: true, country_iso: "NL", asn: null, org: null, url_count: 1, attempts: 3,
    first_seen: "2026-08-02T00:00:00Z", last_seen: "2026-08-02T00:00:00Z", urls: ["http://5.6.7.8/only"] },
];

describe("lib/servers", () => {
  it("names the file of an address, and nothing for a folder", () => {
    expect(fileOf("http://1.2.3.4/a/loader.sh?x=1")).toBe("loader.sh");
    expect(fileOf("http://1.2.3.4/a/")).toBeNull();
    expect(fileOf("http://1.2.3.4")).toBeNull();
  });

  it("gives a lifetime in UTC days", () => {
    expect(lifetime(HOSTS[0])).toMatchObject({ oneDay: false, text: "1 Jul to 3 Sept 2026" });
    expect(lifetime(HOSTS[1])).toMatchObject({ oneDay: true, text: "1 Aug 2026" });
    expect(lifetime({}).text).toBe("");
  });

  it("puts them on one axis, with few enough labels", () => {
    const { at, ticks } = timeAxis(HOSTS);
    expect(at("2026-07-01T00:00:00Z")).toBe(0);
    expect(at("2026-09-04T00:00:00Z")).toBe(100);
    expect(ticks.map((t) => t.label)).toEqual(["Jul", "Aug", "Sept"]);
    const long = timeAxis([{ first_seen: "2025-11-26T00:00:00Z", last_seen: "2026-12-21T00:00:00Z" }]).ticks;
    expect(long.length).toBeLessThanOrEqual(5);
    expect(long.at(-1).label).toBe("Dec");
    expect(timeAxis([]).ticks).toEqual([]);
  });

  it("counts names that always come together as one", () => {
    expect(sharedNames(HOSTS)).toEqual([{ name: "loader.sh", servers: 2, pick: "name:loader.sh", others: 1 }]);
    expect(sharedNames(HOSTS, "arm7")[0].name).toBe("arm7");
    expect(sharedNames([])).toEqual([]);
  });

  it("knows which servers a pick is about, and what to say of it", () => {
    const pick = (kind, value) => ({ kind, value });
    expect(HOSTS.map((h) => matchesPick(h, pick("name", "arm7")))).toEqual([true, true, false]);
    expect(pickText(HOSTS, pick("cc", "NL"))).toBe("1 of 3 download servers is there.");
    expect(pickText(HOSTS, pick("asn", 15169))).toBe("1 of 3 download servers is in this network.");
    // Two of the first server's twelve files are named, so the count is a floor.
    expect(pickText(HOSTS, pick("name", "arm7"))).toBe("A file with this name was on at least 2 of 3 download servers.");
    expect(pickText(HOSTS, pick("host", "evil.example"))).toBe("Asked for 2 files, 1 time in all, on 1 Aug 2026.");
    expect(pickText(HOSTS, pick("host", "gone.example"))).toBe("Not among the 3 download servers seen so far.");
    expect(pickText(HOSTS, pick("cc", "FI"))).toBe("None of 3 download servers is there.");
    expect(pickText(HOSTS, pick("cred", {}))).toBe("");
    expect(pickText([], pick("cc", "NL"))).toBe("");
  });
});

describe("lib/files, for a table", () => {
  it("says a verdict in a few words, with its ratio", () => {
    expect(verdictWords(FILES[0])).toEqual({ text: "43 of 64 engines", share: 43 / 64 });
    expect(verdictWords(FILES[1])).toEqual({ text: "none of 60 engines", share: 0 });
    expect(verdictWords(FILES[2])).toEqual({ text: "never seen before", share: null });
    expect(verdictWords({})).toEqual({ text: "not checked yet", share: null });
  });

  it("finds a file by its hash, our words for it or VirusTotal's", () => {
    expect(fileMatches(FILES[0], "AAAA")).toBe(true);
    expect(fileMatches(FILES[0], "linux 64-bit")).toBe(true);
    expect(fileMatches(FILES[1], "posix")).toBe(true);
    expect(fileMatches(FILES[2], "elf")).toBe(false);
    expect(fileMatches(FILES[2], " ")).toBe(true);
  });
});

describe("What they leave", () => {
  let fail;
  let filesTotal;
  let requested;
  beforeEach(() => {
    fail = "";
    filesTotal = 3;
    requested = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = vi.fn((url) => {
      const u = String(url);
      requested.push(u);
      if (fail && u.includes(fail)) return Promise.resolve({ ok: false, status: 500 });
      const body = u.includes("/files")
        ? { rows: u.includes("search=") ? [FILES[1]] : FILES, total: u.includes("search=") ? 1 : filesTotal, verdicts: VERDICTS }
        : u.includes("/payload-hosts") ? { rows: HOSTS, total: 3 } : [];
      return Promise.resolve({ ok: true, status: 200, json: async () => body });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const open = async (search = "") => {
    window.history.replaceState(null, "", `/?view=left${search}`);
    render(<App />);
    await screen.findByRole("table", { name: "Download servers" });
  };
  const rowsOf = (name) => within(screen.getByRole("table", { name })).getAllByRole("row").slice(1);

  it("shows each file in plain words, and VirusTotal's own on request", async () => {
    await open();
    const [first] = rowsOf("Captured files");
    expect(first).toHaveTextContent("Linux program, 64-bit PC");
    expect(first).toHaveTextContent("43 of 64 engines");
    expect(within(first).getByRole("link")).toHaveAttribute("href", `https://www.virustotal.com/gui/file/${sha("a")}`);
    expect(screen.queryByText("ELF 64-bit LSB executable, x86-64")).toBeNull();
    const button = within(first).getByRole("button", { expanded: false });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("ELF 64-bit LSB executable, x86-64")).toBeInTheDocument();
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
  });

  it("filters by a clause of the sentence or by the key, and back", async () => {
    await open();
    fireEvent.click(within(screen.getByRole("heading", { level: 1 })).getByRole("link", { name: "1 had never been seen" }));
    expect(window.location.search).toBe("?view=left&verdict=notFound");
    expect(rowsOf("Captured files")).toHaveLength(1);
    expect(screen.getByText("1 of 3 files")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "1 flagged by no engine" }));
    expect(rowsOf("Captured files")[0]).toHaveTextContent("none of 60 engines");
    fireEvent.click(screen.getByRole("link", { name: "Show all files" }));
    expect(window.location.search).toBe("?view=left");
    expect(rowsOf("Captured files")).toHaveLength(3);
  });

  it("opens an old link on the file it names, unfolded", async () => {
    window.history.replaceState(null, "", `/?view=malware&file=${sha("b")}`);
    render(<App />);
    expect(await screen.findByText("POSIX shell script")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue(sha("b"));
    expect(requested.some((u) => u.includes("search="))).toBe(false);
  });

  it("has the API search once there are more files than it gives at once", async () => {
    filesTotal = 1200;
    await open("&file=posix");
    await waitFor(() => expect(requested.some((u) => u.includes("/files") && u.includes("search=posix"))).toBe(true));
    expect(await screen.findByText("1 of 1,200 files")).toBeInTheDocument();
    expect(rowsOf("Captured files")[0]).toHaveTextContent("Shell script");
  });

  it("never links to a download address, nor writes one whole", async () => {
    await open();
    expect(screen.getByText("35.237.91[.]38")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "12 files from 35.237.91[.]38" }));
    expect(screen.getByText("hxxp://35.237.91[.]38/loader.sh")).toBeInTheDocument();
    expect(screen.getByText("and 10 more")).toBeInTheDocument();
    const links = [...document.querySelectorAll("#servers a")].map((a) => a.getAttribute("href"));
    expect(links.some((h) => /^https?:\/\/(?!www\.virustotal\.com)/.test(h))).toBe(false);
    expect(links).toContain("https://www.virustotal.com/gui/ip-address/35.237.91.38");
  });

  it("brings the servers with a followed file name to the top, unfolded", async () => {
    await open("&pick=name%3Aonly");
    const [first] = rowsOf("Download servers");
    expect(first).toHaveTextContent("5.6.7[.]8");
    expect(screen.getByText("hxxp://5.6.7[.]8/only")).toBeInTheDocument();
    expect(await screen.findByText(/A file with this name was on at least 1 of 3/)).toBeInTheDocument();
  });

  it("leaves a server picked in the table where it is", async () => {
    await open();
    fireEvent.click(screen.getByRole("link", { name: "evil[.]example" }));
    expect(window.location.search).toBe("?view=left&pick=host%3Aevil.example");
    expect(rowsOf("Download servers")[0]).toHaveTextContent("35.237.91[.]38");
  });

  it("filters the servers seen on one day", async () => {
    await open("&lifetime=one-day");
    expect(rowsOf("Download servers")).toHaveLength(2);
    fireEvent.click(screen.getByRole("link", { name: "Show all servers" }));
    expect(rowsOf("Download servers")).toHaveLength(3);
  });

  it("keeps the rest when one of the two lists fails", async () => {
    fail = "/files";
    await open();
    expect(screen.getByText(/Could not load the files/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/is kept and looked up on VirusTotal/);
    expect(rowsOf("Download servers")).toHaveLength(3);
  });
});
