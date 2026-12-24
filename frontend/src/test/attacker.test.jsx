import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../App";
import AttackerPage from "../views/AttackerPage";
import WhoPage from "../views/WhoPage";
import { attackerStory } from "../lib/attackerStory";
import { isPrivateIp, parseIp } from "../lib/ip";

const T0 = "2026-12-01T10:00:00.000Z";
const after = (ms) => new Date(new Date(T0).getTime() + ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** A profile as the API returns it, quiet unless told otherwise. */
const profile = (over = {}, span = 0) => ({
  ip: "203.0.113.9",
  country_iso: "BR",
  city: "Sao Paulo",
  asn: 64512,
  org: "Example Telecom",
  events: 1,
  first_seen: T0,
  last_seen: after(span),
  active_days: Math.ceil(span / DAY) || 1,
  sessions: 1,
  sessions_with_commands: 0,
  logins: 0,
  passwords: 0,
  usernames: 0,
  credential_pairs: 0,
  commands: 0,
  distinct_commands: 0,
  window: { capped: false, limit: 20000, from: T0, to: after(span) },
  top_credentials: [],
  top_commands: [],
  download_urls: { total: 0, rows: [] },
  files: [],
  recent_sessions: [],
  client: { client_version: null, hassh: null, shared_with: null },
  tunnels: { requests: 0, destinations: [] },
  peer: null,
  payload_host: null,
  ...over,
});

const UNSEEN = profile({ events: 0, sessions: 0, first_seen: null, last_seen: null, active_days: 0,
  window: { capped: false, limit: 20000, from: null, to: null } });

describe("attackerStory", () => {
  it("tells the common case in one sentence", () => {
    expect(attackerStory(profile({ events: 1236, sessions: 412, logins: 412, passwords: 412 }, 3 * DAY))).toBe(
      "This address in Brazil tried 412 passwords over 3 days and never ran a command."
    );
  });

  it("handles one of everything", () => {
    expect(attackerStory(profile({ events: 3, logins: 1, passwords: 1, commands: 1, sessions_with_commands: 1 }, 5000))).toBe(
      "This address in Brazil tried one password and ran 1 command."
    );
    expect(attackerStory(profile())).toBe("This address in Brazil connected once and never tried to log in.");
  });

  it("says when the same password was tried over and over", () => {
    expect(attackerStory(profile({ events: 40, sessions: 40, logins: 40, passwords: 1 }, 2 * HOUR))).toMatch(
      /tried the same password 40 times in 2 hours/
    );
    // Many attempts, few passwords: both figures matter.
    expect(attackerStory(profile({ events: 1200, sessions: 400, logins: 1200, passwords: 3 }, HOUR))).toMatch(
      /made 1,200 login attempts with 3 passwords in 1 hour/
    );
    // A few repeats are not worth a second figure.
    expect(attackerStory(profile({ events: 430, sessions: 400, logins: 430, passwords: 412 }, HOUR))).toMatch(
      /tried 412 passwords in 1 hour/
    );
  });

  it("does not call an attempt with no password a password", () => {
    expect(attackerStory(profile({ events: 2, logins: 2, passwords: 0 }, 1000))).toMatch(
      /made 2 login attempts without a password/
    );
  });

  it("counts the sessions that ran something, out of all of them", () => {
    const p = { events: 90, sessions: 30, logins: 30, passwords: 30, commands: 45 };
    expect(attackerStory(profile({ ...p, sessions_with_commands: 12 }, HOUR))).toMatch(/ran commands in 12 of its 30 visits/);
    expect(attackerStory(profile({ ...p, sessions_with_commands: 30 }, HOUR))).toMatch(/ran commands in all 30 of its visits/);
    expect(attackerStory(profile({ ...p, sessions: 2, sessions_with_commands: 2 }, HOUR))).toMatch(/ran commands in both of its visits/);
  });

  it("covers commands with no login on record", () => {
    expect(attackerStory(profile({ events: 5, commands: 4, sessions_with_commands: 1 }, 4 * MIN))).toBe(
      "This address in Brazil ran 4 commands in 4 minutes."
    );
  });

  it("picks a unit that reads naturally", () => {
    const at = (ms, over = {}) => attackerStory(profile({ events: 9, logins: 9, passwords: 9, ...over }, ms));
    expect(at(20_000)).toMatch(/in under a minute/);
    expect(at(MIN)).toMatch(/in 1 minute and/);
    expect(at(59.7 * MIN)).toMatch(/in 1 hour and/);
    expect(at(30 * HOUR)).toMatch(/in 30 hours/);
    expect(at(37 * HOUR)).toMatch(/over 2 days/);
    expect(at(100 * DAY)).toMatch(/over 3 months/);
  });

  it("does not turn two visits into a siege", () => {
    expect(attackerStory(profile({ events: 6, sessions: 2, logins: 2, passwords: 2, active_days: 2 }, 151 * DAY))).toMatch(
      /tried 2 passwords on 2 days spread over 5 months/
    );
  });

  it("says that the figures cover a window when they do", () => {
    const story = attackerStory(
      profile(
        { events: 20000, sessions: 6000, logins: 6600, passwords: 6000, first_seen: "2026-01-01T00:00:00Z",
          window: { capped: true, limit: 20000, from: T0, to: after(5 * DAY) } },
        5 * DAY
      )
    );
    expect(story).toMatch(/^In its newest 20,000 events, this address in Brazil tried 6,000 passwords over 5 days/);
  });

  it("uses an article where English does, and drops a missing country", () => {
    expect(attackerStory(profile({ country_iso: "NL" }))).toMatch(/^This address in the Netherlands connected/);
    expect(attackerStory(profile({ country_iso: "US" }))).toMatch(/in the United States/);
    expect(attackerStory(profile({ country_iso: null }))).toBe("This address connected once and never tried to log in.");
  });

  it("adds the most telling other fact, and only one", () => {
    const extra = {
      peer: { list_count: 1, lists: 9 },
      tunnels: { requests: 1, destinations: [] },
      client: { client_version: null, hassh: "a", shared_with: 1 },
    };
    expect(attackerStory(profile(extra))).toMatch(/It was also on 1 peer list that a botnet worm brought with it\.$/);
    expect(attackerStory(profile({ ...extra, peer: null }))).toMatch(/It also tried once to relay traffic through the server\.$/);
    expect(attackerStory(profile({ client: extra.client }))).toMatch(/same fingerprint as one other address seen here\.$/);
    expect(attackerStory(profile({ client: { shared_with: 1500 } }))).toMatch(/as 1,500 other addresses seen here\.$/);
    expect(attackerStory(profile({ client: { shared_with: 0 } }))).not.toMatch(/fingerprint/);
  });

  it("explains an address that never connected but is known", () => {
    expect(attackerStory({ ...UNSEEN, peer: { list_count: 54, lists: 270 } })).toBe(
      "This address in Brazil has never connected here, but it was on 54 peer lists that a botnet worm brought with it. The worm is handed machines it has already infected."
    );
    expect(attackerStory({ ...UNSEEN, payload_host: { urls: 1 } })).toBe(
      "This address in Brazil has never connected here, but attackers' commands download files from 1 URL on it."
    );
  });

  it("survives a profile with fields missing", () => {
    expect(attackerStory(null)).toBe("");
    expect(attackerStory(UNSEEN)).toBe("");
    expect(attackerStory({ events: 5, logins: 5, passwords: 5 })).toBe("This address tried 5 passwords and never ran a command.");
    expect(attackerStory({ events: 5, logins: 5, passwords: 5, first_seen: "nonsense", last_seen: T0 })).not.toMatch(/NaN|undefined|null/);
  });
});

describe("parseIp", () => {
  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["  203.0.113.7\n", "203.0.113.7"],
    ["203.0.113[.]7", "203.0.113.7"],
    ["203.0.113.7:51234", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:DB8:0:0::1", "2001:db8::1"],
    ["[2001:db8::1]:22", "2001:db8::1"],
  ])("reads %j the way a log writes it", (raw, ip) => expect(parseIp(raw)).toBe(ip));

  it.each(["", null, "1.2.3", "1.2.3.4.5", "1.2.3.256", "01.2.3.4", "1.2.3.4/16", "example.com", "12:34", "dead", "fe80::1%eth0", "[x]"])(
    "refuses %j",
    (raw) => expect(parseIp(raw)).toBeNull()
  );

  it("knows which addresses stay inside a network", () => {
    for (const ip of ["10.0.0.5", "192.168.1.1", "172.16.0.1", "172.31.9.9", "127.0.0.1", "169.254.1.1", "100.64.0.1", "::1", "fe80::1", "fd00::1"])
      expect(isPrivateIp(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "192.169.0.1", "2001:db8::1"]) expect(isPrivateIp(ip), ip).toBe(false);
  });
});

const FULL = profile(
  {
    ip: "1.2.3.4",
    events: 20000, sessions: 900, sessions_with_commands: 400, logins: 900, passwords: 880, credential_pairs: 890,
    commands: 1200, distinct_commands: 1,
    window: { capped: true, limit: 20000, from: T0, to: after(DAY) },
    top_credentials: [{ username: "root", password: "123456", total: 7 }],
    top_commands: [{ command: "uname -a", length: 8, total: 1200, tags: ["T1082"] }],
    download_urls: { total: 1, rows: ["http://9.8.7.6/x.sh"] },
    client: { client_version: "SSH-2.0-Go", hassh: "abcdef", shared_with: 692 },
    recent_sessions: [{ session_id: "abc123", started_at: T0, ended_at: after(5000), logins: 1, commands: 3 }],
  },
  DAY
);

/** Routes the stubbed fetch: a profile per address, 404 for the rest. */
const stubFetch = (profiles = {}, rest = () => []) => {
  const requested = [];
  global.fetch = vi.fn((url) => {
    const u = String(url);
    requested.push(u);
    const ip = u.match(/\/ips\/(.+)$/)?.[1];
    if (ip) {
      const body = profiles[decodeURIComponent(ip)];
      if (typeof body === "number") return Promise.resolve({ ok: false, status: body });
      return Promise.resolve(body ? { ok: true, status: 200, json: async () => body } : { ok: false, status: 404 });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => rest(u) });
  });
  return requested;
};

const EVENTS = [
  { timestamp: T0, src_ip: "1.2.3.4", username: null, password: null, command: null, country_iso: "BR", tags: [] },
  { timestamp: after(1000), src_ip: "1.2.3.4", username: "root", password: "123456", command: null, country_iso: "BR", tags: [] },
  { timestamp: after(3000), src_ip: "1.2.3.4", username: null, password: null, command: "uname -a", country_iso: "BR", tags: ["T1082"] },
];
const VISIT = (id) => ({
  session: { session_id: id, src_ip: "1.2.3.4", country_iso: "BR", duration_ms: 3000, events: 3, truncated: false },
  events: EVENTS,
});
const answersFor = (u) => {
  const visit = u.match(/\/sessions\/([a-z0-9]+)$/)?.[1];
  if (visit) return VISIT(visit);
  if (u.includes("/latest")) return [{ ...EVENTS[1], session_id: "abc123" }];
  if (u.includes("/creds")) return { rows: [{ username: "root", password: "123456", total: 194, unique_ips: 47, first_seen: T0 }], total: 1 };
  if (u.includes("/payload-hosts")) {
    return { rows: [
      { host: "9.8.7.6", urls: ["http://9.8.7.6/x.sh"], url_count: 1, first_seen: T0, last_seen: T0 },
      { host: "5.5.5.5", urls: ["http://5.5.5.5/x.sh"], url_count: 1, first_seen: T0, last_seen: T0 },
    ], total: 2 };
  }
  return [];
};

describe("the attacker's page", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());
  const heading = () => screen.findByRole("heading", { level: 1 });

  it("answers who it is, and says what the figures cover", async () => {
    stubFetch({ "1.2.3.4": FULL }, answersFor);
    render(<AttackerPage ip="1.2.3.4" session="" />);
    expect(screen.getByText("Who is 1.2.3.4?")).toBeInTheDocument();
    await waitFor(async () => expect(await heading()).toHaveTextContent(/^An address in Brazil .*newest 20,000 events/));
    expect(screen.getByText(/a plus means at least that many/)).toBeInTheDocument();
    // A capped count is a floor.
    expect(screen.getAllByText("900+", { selector: "dd" })).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Example Telecom" })).toHaveAttribute("href", expect.stringContaining("view=who&origins=asn&asn=64512&pick=asn%3A64512#networks"));
  });

  it("shows the visit with the most in it, and says where its traces lead", async () => {
    stubFetch({ "1.2.3.4": { ...FULL, recent_sessions: [
      { session_id: "newest", started_at: after(9000), ended_at: after(9500), logins: 1, commands: 0 },
      { session_id: "abc123", started_at: T0, ended_at: after(3000), logins: 1, commands: 1 },
    ] } }, answersFor);
    render(<AttackerPage ip="1.2.3.4" session="" />);
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true"]);
    expect(await screen.findByText("Gets in with this login")).toBeInTheDocument();
    expect(await screen.findByText(/47 addresses have tried the same one since/)).toBeInTheDocument();
    // Live malware: never clickable, never whole.
    expect(screen.getByRole("link", { name: "9.8.7[.]6" })).toHaveAttribute("href", expect.stringContaining("pick=host%3A9.8.7.6"));
    expect(await screen.findByText(/One other server has handed out one with the same name: 5\.5\.5\[\.\]5/)).toBeInTheDocument();
    expect(screen.getByText(/692 other addresses have the same fingerprint/)).toBeInTheDocument();
  });

  it("changes visits in place, on the same page", async () => {
    window.history.replaceState(null, "", "/?session=abc123");
    stubFetch({ "1.2.3.4": { ...FULL, recent_sessions: [
      { session_id: "newest", started_at: after(9000), ended_at: after(9500), logins: 1, commands: 0 },
      { session_id: "abc123", started_at: T0, ended_at: after(3000), logins: 1, commands: 1 },
    ] } }, answersFor);
    render(<AttackerPage ip="" session="abc123" />);
    const [newest, asked] = await screen.findAllByRole("tab");
    expect(asked).toHaveAttribute("aria-selected", "true");
    const before = window.history.length;
    fireEvent.click(newest);
    expect(newest).toHaveAttribute("aria-selected", "true");
    expect(new URLSearchParams(window.location.search).get("session")).toBe("newest");
    // Nothing else moves in the address: with the attacker's in it, the next
    // thing followed would have opened the page anew.
    expect(new URLSearchParams(window.location.search).get("ip")).toBeNull();
    expect(window.history.length).toBe(before);
  });

  it("leaves out the parts it has nothing for", async () => {
    stubFetch({ "203.0.113.9": profile() });
    render(<AttackerPage ip="203.0.113.9" session="" />);
    await waitFor(async () => expect(await heading()).toHaveTextContent(/connected once/));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Found another address in your own logs?"]);
  });

  it("tells never seen, not an address, and failed apart", async () => {
    const requested = stubFetch({ "1.1.1.1": 503 });
    const { unmount } = render(<AttackerPage ip="8.8.4.4" session="" />);
    await waitFor(async () => expect(await heading()).toHaveTextContent(/has never been here/));
    unmount();
    const second = render(<AttackerPage ip="1.1.1.1" session="" />);
    await waitFor(async () => expect(await heading()).toHaveTextContent("This address could not be looked up."));
    second.unmount();
    render(<AttackerPage ip="'; DROP TABLE" session="" />);
    expect(await heading()).toHaveTextContent("That is not an IP address.");
    expect(requested).toHaveLength(2); // nonsense is not sent
  });

  it("says plainly that a visit is not there", async () => {
    global.fetch = vi.fn(async () => ({ ok: false, status: 404 }));
    render(<AttackerPage ip="" session="gone" />);
    await waitFor(async () => expect(await heading()).toHaveTextContent("No visit is stored under this link."));
    expect(screen.queryByText(/API error/)).toBeNull();
  });
});

describe("the attacker's page in the app", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    window.history.replaceState(null, "", "/");
    stubFetch({ "1.2.3.4": FULL }, answersFor);
  });
  afterEach(() => vi.restoreAllMocks());

  it("opens from the feed, names itself in the tab, and Back returns", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: "1.2.3.4" }));
    expect(window.location.search).toBe("?ip=1.2.3.4");
    expect(await screen.findByText("Who is 1.2.3.4?")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("1.2.3.4"));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(await screen.findByText(/^A Raspberry Pi in Finland/)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Hunajapannu.fi"));
  });

  it("opens a shared link to a visit, and Back leads to the front page", async () => {
    window.history.replaceState(null, "", "/?session=abc123");
    render(<App />);
    expect(await screen.findByText("Who is 1.2.3.4?")).toBeInTheDocument();
    expect(await screen.findByText("Gets in with this login")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(window.location.search).toBe("");
  });
});

describe("Check an address", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/?view=who");
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubFetch({ "1.2.3.4": FULL });
  });
  afterEach(() => vi.restoreAllMocks());
  const check = (text) => {
    fireEvent.change(screen.getByLabelText("IP address to check"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
  };

  it("answers in place, whichever way it goes, and keeps the question in the url", async () => {
    render(<WhoPage />);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();

    check("1.2.3.4:51234");
    expect(await screen.findByText(/^In its newest 20,000 events/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Everything it did" })).toHaveAttribute("href", expect.stringContaining("ip=1.2.3.4"));
    expect(new URLSearchParams(window.location.search).get("check")).toBe("1.2.3.4:51234");

    check("8.8.4.4");
    expect(await screen.findByText("8.8.4.4 has never connected to this honeypot.")).toBeInTheDocument();
    expect(screen.getByText(/does not mean the address is harmless/)).toBeInTheDocument();

    check("192.168.1.20");
    expect(await screen.findByText("192.168.1.20 is a private address.")).toBeInTheDocument();

    check("example.com");
    expect(await screen.findByText("That is not an IP address.")).toBeInTheDocument();
  });
});
