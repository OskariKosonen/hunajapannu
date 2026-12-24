import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { coverageNote, fingerprintNote, peersFact, shareOf } from "../lib/origins";

/** The page about who attacks, in the app, since following reaches across all of it. */

const NETWORKS = [
  { asn: 14061, org: "DIGITALOCEAN-ASN", total: "3000", unique_ips: "44" },
  { asn: 209854, org: "Cyberzone S.A.", total: "2500", unique_ips: "13" },
  ...Array.from({ length: 48 }, (_, i) => ({ asn: 60000 + i, org: `Net ${i}`, total: String(90 - i), unique_ips: "2" })),
];
const SMALL = { asn: 3356, org: "LEVEL3", total: "1", unique_ips: "1" };
const COUNTRIES = [
  { country_iso: "NL", total: "4000", unique_ips: "40" },
  ...["US", "GB", "CN", "DE", "SE", "RO", "IN", "SG", "VN", "BG", "ID", "RU", "HK", "TW", "KR", "IR", "BR", "CH", "FR", "CA", "BD", "UY", "AU", "JP", "FI", "NO"].map(
    (country_iso, i) => ({ country_iso, total: String(200 - i), unique_ips: "3" })
  ),
];
const PEERS = {
  rows: Array.from({ length: 12 }, (_, i) => ({
    peer_ip: `198.51.100.${i + 1}`, list_count: 41 - i, country_iso: i < 3 ? "NL" : "US", asn: i < 2 ? 14061 : null, org: i < 2 ? "DIGITALOCEAN-ASN" : null,
    first_seen: "2025-11-27T00:00:00Z", last_seen: "2026-09-26T00:00:00Z",
  })),
  total: 1930, lists: 163, emptyLists: 46, distribution: { once: 1500, few: 300, some: 100, core: 30 },
};
const CLIENTS = {
  days: 30, sessions: 100, ips: 900, fingerprints: 12, versioned: 100, versionCount: 3,
  versions: [{ client_version: "SSH-2.0-Go", sessions: 84, ips: 900 }, { client_version: "SSH-2.0-libssh_0.9.6", sessions: 16, ips: 9 }],
  hassh: [{ hassh: "06046964c022c6407d15a27b12a6a4fb", sessions: 80, ips: 700, countries: 41, networks: 90, client_version: "SSH-2.0-Go" }],
};

const answer = (url) => {
  if (url.includes("/peers")) return PEERS;
  if (url.includes("/clients")) return CLIENTS;
  if (url.includes("/top-countries")) return COUNTRIES;
  if (url.includes("/origins/concentration")) return { events: 10000, networks: 4191, thresholds: [{ share: 0.5, networks: 2 }, { share: 0.8, networks: 58 }, { share: 0.9, networks: 223 }], top: [] };
  if (url.includes("/top-asn")) {
    const params = new URLSearchParams(url.split("?")[1]);
    const search = params.get("search");
    const found = [...NETWORKS, SMALL].filter((n) => !search || String(n.asn).includes(search) || n.org.toLowerCase().includes(search.toLowerCase()));
    return { rows: found.slice(0, Number(params.get("limit"))), total: search ? found.length : 4191 };
  }
  if (url.includes("/summary")) return { lifetimeEvents: 10000, lifetimeUniqueIps: 9, lifetimeCountries: 27, firstEventAt: "2025-11-24T11:17:57.647Z" };
  return [];
};

let broken;
beforeEach(() => {
  broken = "none";
  vi.spyOn(console, "error").mockImplementation(() => {});
  global.fetch = vi.fn((url) =>
    Promise.resolve(String(url).includes(broken) ? { ok: false, status: 500 } : { ok: true, status: 200, json: () => Promise.resolve(answer(String(url))) })
  );
});
afterEach(() => vi.restoreAllMocks());

const open = (search = "?view=who") => {
  window.history.replaceState(null, "", `/${search}`);
  render(<App />);
};
const bar = () => screen.getByText(/^Following/).closest('[role="status"]');
const params = () => new URLSearchParams(window.location.search);

describe("Who attacks", () => {
  it("opens with the finding, and what it would take to stop more", async () => {
    open();
    // The page is a download of its own, and the first test waits for it.
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2 of 4,191 networks sent half of all events."), { timeout: 5000 });
    expect(screen.getByText(/Blocking the 58 busiest would have stopped 80%.*For 90% it takes 223\./)).toBeInTheDocument();
  });

  it("lists countries, finds one by name, and follows it everywhere", async () => {
    open();
    const table = await screen.findByRole("table", { name: "Countries" });
    expect(within(table).getAllByRole("row")).toHaveLength(26);
    fireEvent.change(screen.getByRole("searchbox", { name: "Country" }), { target: { value: "finl" } });
    expect(within(screen.getByRole("table", { name: "Countries" })).getAllByRole("row")).toHaveLength(2);
    expect(params().get("country")).toBe("finl");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    fireEvent.click(within(screen.getByRole("table", { name: "Countries" })).getByRole("link", { name: "Netherlands" }));
    expect(params().get("pick")).toBe("cc:NL");
    expect(bar()).toHaveTextContent("4,000 events from 40 addresses, 40.0% of all. 3 of the 12 machines the botnet lists most are there.");
    const peers = screen.getByRole("table", { name: "Machines on the most lists" });
    expect(within(peers).getAllByRole("link", { name: "Netherlands" })[0]).toHaveAttribute("aria-current", "true");
  });

  it("keeps the followed one in the table when its place is further down", async () => {
    open("?view=who&pick=cc:NO");
    const table = await screen.findByRole("table", { name: "Countries" });
    expect(within(table).getAllByRole("row").at(-1)).toHaveTextContent("Norway");
  });

  it("follows a network from its row, which lights it in the strip", async () => {
    open("?view=who&origins=asn");
    const table = await screen.findByRole("table", { name: "Networks" });
    await waitFor(() => expect(within(table).getAllByRole("row")[2]).toHaveTextContent("Cyberzone S.A.209854132,50025.0%55.0%"));
    fireEvent.click(within(table).getByRole("link", { name: "DigitalOcean" }));
    expect(bar()).toHaveTextContent("Following DigitalOcean3,000 events from 44 addresses. 2 of the 12 machines the botnet lists most are there.");
    expect(document.querySelectorAll('[role="img"] .bg-honey')).toHaveLength(1);
    // The row itself lets go again.
    fireEvent.click(within(table).getByText("14061"));
    expect(params().get("pick")).toBeNull();
  });

  it("opens an attacker's network found and followed, however small", async () => {
    open("?view=who&origins=asn&asn=3356&pick=asn:3356#networks");
    const table = await screen.findByRole("table", { name: "Networks" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    expect(within(table).getByRole("link", { name: "LEVEL3" })).toHaveAttribute("aria-current", "true");
    await waitFor(() => expect(bar()).toHaveTextContent("Following LEVEL31 event from 1 address."));
    expect(document.querySelectorAll('[role="img"] .bg-honey')).toHaveLength(1);
    expect(await screen.findByRole("heading", { name: /share one SSH fingerprint/ })).toBeInTheDocument();
  });

  it("says on the tab when the other table failed", async () => {
    broken = "/top-asn";
    open();
    expect(await screen.findByRole("tab", { name: "Networks (not loaded)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Countries" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows the software behind the visits, and the fingerprint that many share", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "700 addresses in 41 countries share one SSH fingerprint." })).toBeInTheDocument();
    expect(screen.getByText("06046964c022c6407d15a27b12a6a4fb")).toBeInTheDocument();
    const software = screen.getByRole("table", { name: "SSH software" });
    expect(within(software).getAllByRole("row")[1]).toHaveTextContent("Go");
    expect(within(software).getAllByRole("row")[1]).toHaveTextContent("84.0%");
  });

  it("explains the botnet, with its denominators, and leads to each machine", async () => {
    open();
    expect(await screen.findByRole("heading", { name: /1,930 other machines\. 30 of them were on 15 or more/ })).toBeInTheDocument();
    expect(screen.getByText(/The worm is called Panchan.*From 163 lists caught here, 46 of them empty\./)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^1,930 machines: 30 on 15 or more lists/ })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Machines on the most lists" });
    expect(within(table).getAllByRole("row")).toHaveLength(11);
    expect(within(table).getByRole("link", { name: "198.51.100.1" })).toHaveAttribute("href", expect.stringContaining("ip=198.51.100.1"));
    // The other one belongs to the countries.
    fireEvent.click(screen.getAllByRole("button", { name: "Show 2 more" }).at(-1));
    expect(within(table).getAllByRole("row")).toHaveLength(13);
  });

  it("still opens when nothing loads", async () => {
    broken = "/";
    open();
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Every attacker is recorded here.");
    expect(await screen.findByRole("heading", { name: "Found an address in your own logs?" })).toBeInTheDocument();
  });
});

describe("the sentences about origins", () => {
  it("do without what is not known", () => {
    expect(coverageNote(null)).not.toMatch(/\d/);
    expect(coverageNote({ thresholds: [{ share: 0.8, networks: 1 }, { share: 0.9, networks: 1 }] })).not.toMatch(/\d/);
    expect(fingerprintNote(null)).not.toMatch(/\d/);
    expect(shareOf(1, 0)).toBe("");
    expect(shareOf(1, 10000)).toBe("under 0.1%");
    expect(shareOf(0, 10)).toBe("0.0%");
    expect(peersFact(PEERS.rows, "host", "x")).toBe("");
    expect(peersFact(PEERS.rows, "cc", "FI")).toBe("");
    expect(peersFact(PEERS.rows.slice(2, 4), "cc", "NL")).toBe("1 of the 2 machines the botnet lists most is there.");
  });
});
