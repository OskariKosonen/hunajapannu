import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import RunningPage from "../views/RunningPage";
import {
  axisLabels,
  coverage,
  describeDays,
  formatSpanOfDays,
  runsOf,
  sliceRange,
  spreadMarkers,
  weekdayPattern,
  weekdaySentence,
} from "../lib/history";
import { INCIDENTS } from "../lib/incidents";
import { clearApiCache } from "../hooks/useApi";

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Every day from..to, with `events(day)` deciding the figure; null is a gap. */
const makeDays = (from, to, events = () => 1000) => {
  const days = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) {
    const day = iso(t);
    const n = events(day);
    const counted = n != null;
    days.push({
      day,
      state: counted ? "counted" : "empty",
      events: n,
      logins: counted ? 5 : null,
      commands: counted ? 0 : null,
      connections: counted ? 1 : null,
      uniqueIps: counted ? 7 : null,
      sessions: counted ? 1 : null,
    });
  }
  return days;
};

const AUG_GAP = ["2026-08-12", "2026-08-13", "2026-08-14"];
const days = makeDays("2025-11-24", "2026-12-24", (d) =>
  AUG_GAP.includes(d) ? null : d === "2026-04-19" ? 168000 : 24000
);
const HISTORY = {
  timezone: "UTC",
  from: "2025-11-24",
  to: "2026-12-24",
  summary: {
    days: 395,
    daysWithData: 392,
    daysPending: 0,
    events: 1,
    medianDay: 24000,
    busiestDay: { day: "2026-04-19", events: 168000 },
    longestGap: { from: "2026-08-12", to: "2026-08-14", days: 3 },
  },
  days,
};

describe("the arithmetic", () => {
  it("draws the line in runs, so a gap is a gap", () => {
    expect(runsOf(makeDays("2026-01-01", "2026-01-05", (d) => (d === "2026-01-03" ? null : 1)), "counted")).toEqual([
      { start: 0, end: 1 },
      { start: 3, end: 4 },
    ]);
  });

  it("slices from the end, and treats an unknown range as everything", () => {
    expect(sliceRange(days, "30")).toHaveLength(30);
    expect(sliceRange(days, "30")[29].day).toBe("2026-12-24");
    for (const range of ["all", "", "-3", "x"]) expect(sliceRange(days, range)).toHaveLength(396);
  });

  it("labels months over a long range, and says which year", () => {
    const labels = axisLabels(days, 20).map((l) => l.text);
    expect(labels[0]).toBe("Dec");
    expect(labels).toContain("Jan 2026");
    // On a phone only some fit, and they stay evenly spaced.
    expect(axisLabels(days, 5).length).toBeLessThanOrEqual(5);
  });

  it("labels days over a short one", () => {
    expect(axisLabels(sliceRange(days, "30"), 6).map((l) => l.text)[0]).toBe("25 Nov");
  });

  it("keeps the numbered markers apart and inside the chart", () => {
    const xs = spreadMarkers([100, 105, 110, 298], 20, 290);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(20);
    expect(xs[3]).toBeLessThanOrEqual(290);
    expect(xs[0]).toBe(100);
  });

  it("writes spans of days the way a person would", () => {
    expect(formatSpanOfDays("2026-08-12", "2026-08-14")).toBe("12 to 14 Aug 2026");
    expect(formatSpanOfDays("2026-10-22", "2026-11-03")).toBe("22 Oct to 3 Nov 2026");
    expect(formatSpanOfDays("2026-09-22", "2026-09-22")).toMatch(/^22 Sept? 2026$/);
    expect(describeDays(["2026-08-12", "2026-08-13", "2026-08-20"])).toBe("12 to 13 Aug 2026 and 20 Aug 2026");
  });

  it("only calls an incident a gap when the data has one", () => {
    const [cloudflare, disk] = ["cloudflare-403", "disk-full"].map((id) => INCIDENTS.find((i) => i.id === id));
    expect(coverage(cloudflare, days)).toEqual({ state: "missing", missing: AUG_GAP });
    // Twelve days of outage, all replayed afterwards: no gap to claim.
    expect(coverage(disk, days)).toEqual({ state: "complete", missing: [] });
    const uncounted = days.map((d) => (d.day === "2026-10-25" ? { ...d, state: "pending" } : d));
    expect(coverage(disk, uncounted).state).toBe("unknown");
  });

  it("compares weekdays by median, without today or the gaps", () => {
    const weekend = (d) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
    const p = weekdayPattern(makeDays("2026-01-01", "2026-03-01", (d) => (weekend(d) ? 100 : 200)), "2026-03-01");
    expect(p.rows[0].name).toBe("Monday");
    expect(p.rows.map((r) => r.median)).toEqual([200, 200, 200, 200, 200, 100, 100]);
    expect(p.spread).toBe(1);
    expect(weekdaySentence(p)).toMatch(/^\w+ is the busiest weekday, 100% above \w+, the quietest\.$/);
    expect(weekdayPattern(makeDays("2026-01-01", "2026-01-10"), "2026-01-10")).toBeNull();
    expect(weekdaySentence(null)).toBe("");
    const even = weekdayPattern(makeDays("2026-01-01", "2026-03-01", (d) => (weekend(d) ? 180 : 200)), "2026-03-01");
    expect(weekdaySentence(even)).toMatch(/hardly a weekly rhythm.* only 11% above/);
  });
});

describe("the year on How it runs", () => {
  const respond = (body, ok = true) => {
    // Its status is tested by itself; here it never answers.
    global.fetch = vi.fn((url) =>
      String(url).includes("/history")
        ? Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) })
        : new Promise(() => {})
    );
  };
  beforeEach(() => {
    clearApiCache();
    window.history.replaceState(null, "", "/?view=running");
    respond(HISTORY);
  });
  afterEach(() => vi.restoreAllMocks());

  it("reads out the last finished day until told otherwise", async () => {
    render(<RunningPage />);
    expect(await screen.findByText("Wednesday, 23 December 2026")).toBeInTheDocument();
    expect(screen.getByText("24,000 events").parentElement).toHaveTextContent("5 login attempts, 0 commands, 7 addresses, 1 visit.");
  });

  it("moves by day and by month from the keyboard, and the url follows", async () => {
    render(<RunningPage />);
    const chart = await screen.findByRole("slider");
    expect(chart).toHaveAttribute("aria-valuetext", "Wednesday, 23 December 2026: 24,000 events");
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(chart).toHaveAttribute("aria-valuetext", expect.stringContaining("22 December"));
    expect(window.location.search).toContain("day=2026-12-22");
    fireEvent.keyDown(chart, { key: "PageDown" });
    expect(window.location.search).toContain("day=2026-11-22");
    fireEvent.keyDown(chart, { key: "Home" });
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(window.location.search).toContain("day=2025-11-24");
  });

  it("says a day without data has none, instead of zero", async () => {
    window.history.replaceState(null, "", "/?view=running&day=2026-08-13");
    render(<RunningPage />);
    const chart = await screen.findByRole("slider");
    expect(chart).toHaveAttribute(
      "aria-valuetext",
      "Thursday, 13 August 2026: no events stored. Incident: Deliveries refused for four days"
    );
    expect(screen.queryByText("0 events")).not.toBeInTheDocument();
    expect(screen.getByText("Incident 1: Deliveries refused for four days").tagName).toBe("A");
  });

  it("sends a hole nobody has explained to its own entry", async () => {
    respond({ ...HISTORY, days: days.map((d) => (d.day === "2026-08-01" ? { ...d, state: "empty", events: null } : d)) });
    window.history.replaceState(null, "", "/?view=running&day=2026-08-01");
    const { container } = render(<RunningPage />);
    const link = await screen.findByText("The cause is unknown");
    expect(container.querySelector(link.getAttribute("href").replace(/^[^#]*/, ""))).toHaveTextContent("One day without data");
  });

  it("draws no bar where there is no data, and brackets the gap", async () => {
    const { container } = render(<RunningPage />);
    await screen.findByRole("slider");
    // One closed shape per day with events, less the unfinished one.
    const bars = [...container.querySelectorAll('[data-series="days"], [data-series="broken"]')].map((p) => p.getAttribute("d"));
    expect(bars.join("").match(/z/g)).toHaveLength(days.length - AUG_GAP.length - 1);
    expect(container.querySelectorAll('[data-series="today"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-series="empty"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-series="incident"]')).toHaveLength(INCIDENTS.length);
  });

  it("makes each number on the chart a way to its entry, and back to the day", async () => {
    const { container } = render(<RunningPage />);
    await screen.findByRole("slider");
    // On the chart, and on the step of the pipeline where it happened.
    const links = screen.getAllByRole("link", { name: "Incident 5: A full disk stopped the database for twelve days" });
    expect(links).toHaveLength(2);
    fireEvent.click(links[0]);
    expect(window.location.hash).toBe("#incident-disk-full");
    expect(container.querySelector("#incident-disk-full")).toHaveFocus();
    expect(screen.getByRole("slider").contains(links[0])).toBe(false);
  });

  it("explains each incident by what the data holds", async () => {
    render(<RunningPage />);
    // The hole is still there in this series, so the page says how it came to be.
    expect(await screen.findByText(/did not follow rotated files yet\. It does now\./)).toBeInTheDocument();
    expect(screen.queryByText(/three days were skipped\. They were restored/)).toBeNull();
    expect(screen.getByText(/replayed afterwards from the logs/)).toBeInTheDocument();
  });

  it("an incident outside the range widens it", async () => {
    window.history.replaceState(null, "", "/?view=running&days=30");
    const { container } = render(<RunningPage />);
    await screen.findByRole("slider");
    expect(container.querySelectorAll('[data-series="incident"]')).toHaveLength(0);
    fireEvent.click(screen.getByRole("link", { name: /11 to 15 Aug 2026, on the chart/ }));
    expect(container.querySelectorAll('[data-series="incident"]')).toHaveLength(INCIDENTS.length);
    expect(window.location.search).toContain("day=2026-08-11");
    expect(window.location.search).not.toContain("days=30");
    expect(window.location.hash).toBe("#year");
  });

  it("switches the figure and keeps a real zero a zero", async () => {
    render(<RunningPage />);
    await screen.findByRole("slider");
    fireEvent.click(within(screen.getByRole("group", { name: "Figure" })).getByText("Commands"));
    expect(screen.getByRole("slider", { name: /^Commands typed per day/ })).toBeInTheDocument();
    expect(window.location.search).toContain("figure=commands");
    expect(screen.getByText("0 commands")).toBeInTheDocument();
  });

  it("does not report uncounted days as a gap, or claim there is none", async () => {
    const pending = days.map((d) =>
      d.day < "2026-12-20" ? { ...d, state: "pending", events: null, commands: null, logins: null, uniqueIps: null, sessions: null } : d
    );
    respond({ ...HISTORY, days: pending, summary: { ...HISTORY.summary, daysWithData: 4, daysPending: 391, longestGap: null } });
    render(<RunningPage />);
    expect(await screen.findByText(/391 are still to count/)).toBeInTheDocument();
    expect(screen.queryByText(/longest gap/)).not.toBeInTheDocument();
    expect(screen.queryByText(/No events are stored for/)).not.toBeInTheDocument();
  });

  it("survives an empty database", async () => {
    respond({ timezone: "UTC", from: null, to: null, summary: null, days: [] });
    render(<RunningPage />);
    expect(await screen.findByText("No history yet.")).toBeInTheDocument();
  });

  it("reports a failed request", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond({}, false);
    render(<RunningPage />);
    expect(await screen.findByText(/Could not load the days/)).toBeInTheDocument();
  });
});
