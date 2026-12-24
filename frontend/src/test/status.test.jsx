import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import SystemStatus from "../components/SystemStatus";
import { clearApiCache } from "../hooks/useApi";
import { formatSpan, headline, stepReadings } from "../lib/status";

const ago = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();

const series = Array.from({ length: 48 }, (_, i) => ({
  at: ago((48 - i) * 1800),
  heartbeats: i === 20 ? 0 : 6,
  cpuTempC: i === 20 ? null : 50 + (i % 3),
  load1: i === 20 ? null : 0.2,
  memUsedPercent: i === 20 ? null : 40,
}));

const STATUS = {
  state: "ok",
  problems: [],
  checkedAt: ago(5),
  sensor: {
    state: "fresh",
    latest: {
      at: ago(125), ageSeconds: 120, uptimeSeconds: 41 * 86400 + 5, cpuTempC: 51.2, load1: 0.31, cpuCount: 4,
      memUsedPercent: 38.4, diskUsedPercent: 61, backlogBytes: 512, deadletterBatches: 0, lastDeliveryAt: ago(140),
    },
    reportingSince: ago(10 * 86400),
    heartbeats24h: 282,
    series,
  },
  delivery: { lastEventAt: ago(12), lastEventAgeSeconds: 7, stale: false, staleAfterSeconds: 1800, lagSeconds: 6 },
  api: { uptimeSeconds: 7300, commit: "f7c8fc2", deployedAt: ago(7300) },
  database: { up: true, sizeBytes: 8.6e9, diskFreePercent: 14, diskLow: false },
};

describe("formatSpan", () => {
  it("uses the largest whole unit", () => {
    expect([0, 1, 59, 60, 3700, 86_400, 176_400].map(formatSpan)).toEqual([
      "0 seconds", "1 second", "59 seconds", "1 minute", "1 hour", "1 day", "2 days",
    ]);
    expect([null, undefined, -1, NaN].map(formatSpan)).toEqual(["—", "—", "—", "—"]);
  });
});

describe("headline", () => {
  const now = Date.now();
  it("is silent while the first answer is on its way", () => {
    expect(headline(null, false, now)).toBeNull();
  });
  it("names the most important fault and mentions the rest", () => {
    const h = headline({ state: "degraded", problems: ["disk-low", "events-stale"] }, false, now);
    expect(h.title).toBe("No new events are arriving.");
    expect(h.detail).toMatch(/low on disk space/);
  });
  it("does not say events still arrive when they do not", () => {
    // Both at once is what a dead Raspberry Pi looks like.
    const h = headline({ state: "degraded", problems: ["events-stale", "heartbeat-late"] }, false, now);
    expect(h.detail).not.toMatch(/still arriving/);
  });
  it("admits to a fault it has no words for", () => {
    expect(headline({ state: "degraded", problems: ["something-new"] }, false, now).ok).toBe(false);
  });
});

describe("stepReadings", () => {
  const now = Date.now();
  const row = (status, step, label) => stepReadings(status, { now })[step].rows.find((r) => r.label === label);
  const faults = (status) =>
    Object.values(stepReadings(status, { now })).flatMap((s) => s.rows.filter((r) => r.fault).map((r) => r.label));

  it("has the same rows before the answer as after it, so that nothing moves", () => {
    const labels = (status) => Object.values(stepReadings(status, { now })).map((s) => s.rows.map((r) => r.label));
    expect(labels(null)).toEqual(labels(STATUS));
    expect(Object.values(stepReadings(null, { now })).flatMap((s) => s.rows).every((r) => r.value === null)).toBe(true);
    expect(faults(null)).toEqual([]);
  });

  it("marks the reading behind each fault, and no other", () => {
    expect(faults(STATUS)).toEqual([]);
    const broken = (problems, extra) => faults({ ...STATUS, state: "degraded", problems, ...extra });
    expect(broken(["heartbeat-late"])).toEqual(["Last report"]);
    expect(broken(["events-stale"])).toEqual(["Last event"]);
    expect(broken(["disk-low"], { database: { ...STATUS.database, diskLow: true } })).toEqual(["Free disk space"]);
    expect(broken(["database-down"], { database: { ...STATUS.database, up: false } })).toEqual(["Status"]);
  });

  it("does not call an event from the future fresh", () => {
    const skewed = {
      ...STATUS, state: "degraded", problems: ["clock-skewed"],
      delivery: { ...STATUS.delivery, lastEventAt: ago(-3600), lastEventAgeSeconds: -3600 },
    };
    expect(row(skewed, "database", "Last event")).toMatchObject({ value: "1 hour ahead", fault: true });
  });
});

describe("SystemStatus", () => {
  const respond = (body, ok = true) => {
    global.fetch = vi.fn(() => Promise.resolve({ ok, status: ok ? 200 : 502, json: () => Promise.resolve(body) }));
  };
  /** The step's readings, as "Label value" and what is said about it. */
  const step = (name) => screen.getByRole("heading", { name }).closest("li");
  beforeEach(clearApiCache);
  afterEach(() => vi.restoreAllMocks());

  it("says everything works, then shows its figures", async () => {
    respond(STATUS);
    render(<SystemStatus />);
    expect(await screen.findByRole("heading", { name: /^Yes\. The newest event arrived \d+ seconds ago\.$/ })).toBeInTheDocument();
    expect(screen.getByText("41 days")).toBeInTheDocument();
    expect(screen.getByText("0.31 of 4")).toBeInTheDocument();
    expect(screen.getByText(/^282 in the past day\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /f7c8fc2/ })).toHaveAttribute("href", expect.stringContaining("/commit/f7c8fc2"));
  });

  it("breaks the temperature line where no report arrived", async () => {
    respond(STATUS);
    const { container } = render(<SystemStatus />);
    await screen.findByText("41 days");
    const d = container.querySelector('[data-series="line"]').getAttribute("d");
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it("before the first heartbeat, explains the wait and is not alarmed", async () => {
    // The API deploys first, so every visitor in between sees this.
    respond({
      ...STATUS,
      sensor: { state: "never", latest: null, reportingSince: null, heartbeats24h: 0, series: [] },
    });
    render(<SystemStatus />);
    expect(await screen.findByRole("heading", { name: /^Yes\. The newest event arrived \d+ seconds ago\.$/ })).toBeInTheDocument();
    expect(screen.getByText(/No health report from it yet/)).toBeInTheDocument();
    expect(screen.getByText(/the honeypot itself is running/)).toBeInTheDocument();
    expect(screen.queryByText("Waiting to be sent")).not.toBeInTheDocument();
  });

  it("a probe that failed is a dash and not a zero", async () => {
    respond({
      ...STATUS,
      sensor: {
        ...STATUS.sensor,
        latest: { ...STATUS.sensor.latest, cpuTempC: null, load1: null, backlogBytes: null, deadletterBatches: null },
      },
    });
    render(<SystemStatus />);
    await screen.findByText("41 days");
    expect(screen.queryByText("0.0 °C")).not.toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(4);
  });

  it("still answers when the database does not", async () => {
    respond({
      ...STATUS,
      state: "down",
      problems: ["database-down"],
      sensor: { state: "unknown", latest: null, reportingSince: null, heartbeats24h: null, series: [] },
      delivery: { lastEventAt: null, lastEventAgeSeconds: null, stale: null, staleAfterSeconds: 1800, lagSeconds: null },
      database: { up: false, sizeBytes: null, diskFreePercent: 0, diskLow: true },
    });
    render(<SystemStatus />);
    expect(await screen.findByRole("heading", { name: "The database is not answering." })).toBeInTheDocument();
    expect(within(step("Database")).getByText("not answering")).toHaveClass("text-danger");
    expect(screen.getByText(/cannot be read right now/)).toBeInTheDocument();
  });

  it("says so when the API itself is gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond({}, false);
    render(<SystemStatus />);
    expect(await screen.findByRole("heading", { name: "The API is not responding." })).toBeInTheDocument();
    expect(within(step("API")).getByText("not responding")).toHaveClass("text-danger");
    // Nothing is known about the rest, and nothing is claimed.
    expect(screen.queryByText("answering")).not.toBeInTheDocument();
  });
});
