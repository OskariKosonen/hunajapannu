import { describe, it, expect } from "vitest";
import {
  INCIDENTS, KNOWN_GAPS, PIPELINE_STEPS, commitUrl, evidenceFor, incidentList, incidentsAtStep, proseParts, uncoveredGaps,
} from "../lib/incidents";

const DAY = 86_400_000;
const series = (from, to, empty = () => false) => {
  const days = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.push({ day, state: empty(day) ? "empty" : "counted" });
  }
  return days;
};
const JULY = (d) => d >= "2026-07-28" && d <= "2026-08-08";
const year = series("2025-11-24", "2026-12-24", JULY);

describe("INCIDENTS", () => {
  it("numbers them 1, 2, 3 in date order", () => {
    expect(INCIDENTS.map((i) => i.number)).toEqual(INCIDENTS.map((_, i) => i + 1));
    expect(INCIDENTS.map((i) => i.from)).toEqual(INCIDENTS.map((i) => i.from).sort());
  });

  it("gives each a place on the pipeline, a commit and both columns", () => {
    const steps = PIPELINE_STEPS.map((s) => s.id);
    for (const i of INCIDENTS) {
      expect(steps, i.id).toContain(i.step);
      expect(commitUrl(i.commit), i.id).toMatch(/\/commit\/[0-9a-f]{7}$/);
      expect(i.happened && i.changed && i.title && i.outcome, i.id).toBeTruthy();
      expect(i.to >= i.from, i.id).toBe(true);
    }
    expect(PIPELINE_STEPS.flatMap((s) => incidentsAtStep(s.id))).toHaveLength(INCIDENTS.length);
  });
});

describe("incidentList", () => {
  it("is newest first with the gap in its place, unnumbered", () => {
    const list = incidentList(year);
    expect(list.map((i) => i.number ?? i.id)).toEqual([6, 5, 4, 3, 2, 1, "gap-2026-07-28"]);
    expect(list.at(-1)).toMatchObject({ kind: "gap", to: "2026-08-08", title: "Twelve days without data", cause: "The Raspberry Pi was offline" });
  });

  it("is the same before the series has loaded", () => {
    expect(incidentList(undefined)).toEqual(incidentList(year));
  });

  it("drops the gap once its days are stored, and lists a new one", () => {
    expect(uncoveredGaps(series("2026-07-01", "2026-12-24"))).toEqual([]);
    const [gap] = uncoveredGaps(series("2026-07-01", "2026-12-24", (d) => d === "2026-12-01"));
    expect(gap).toMatchObject({ from: "2026-12-01", to: "2026-12-01", title: "One day without data", cause: "The cause is unknown" });
  });

  it("does not list days an incident explains, and keeps the ones beside them", () => {
    expect(uncoveredGaps(series("2026-10-01", "2026-12-24", (d) => d >= "2026-10-23" && d <= "2026-11-02"))).toEqual([]);
    const [gap] = uncoveredGaps(series("2026-08-01", "2026-12-24", (d) => d >= "2026-08-14" && d <= "2026-08-17"));
    expect(gap).toMatchObject({ from: "2026-08-16", to: "2026-08-17" });
  });

  it("does not call today an outage before its first event", () => {
    expect(uncoveredGaps(series("2026-12-01", "2026-12-24", (d) => d === "2026-12-24"))).toEqual([]);
  });

  it("has every gap of the real series covered", () => {
    expect(KNOWN_GAPS).toEqual(uncoveredGaps(year));
  });
});

describe("evidenceFor", () => {
  const byId = (id) => INCIDENTS.find((i) => i.id === id);
  it("follows the data", () => {
    expect(evidenceFor(byId("disk-full"), year)).toMatch(/no gap here/);
    expect(evidenceFor(byId("cloudflare-403"), year)).toMatch(/restored in December/);
    const missing = series("2026-08-01", "2026-12-24", (d) => d === "2026-08-13");
    expect(evidenceFor(byId("cloudflare-403"), missing)).not.toMatch(/restored/);
  });
  it("says nothing when there is nothing to say", () => {
    expect(evidenceFor(byId("size-limit"), year)).toBe("");
    expect(evidenceFor(byId("disk-full"), [])).toBe("");
    expect(evidenceFor(byId("disk-full"), [{ day: "2026-10-25", state: "pending" }])).toBe("");
  });
});

it("proseParts marks code and loses nothing", () => {
  expect(proseParts("keyed on `sha256(command)`, which")).toEqual([
    { text: "keyed on ", code: false },
    { text: "sha256(command)", code: true },
    { text: ", which", code: false },
  ]);
  for (const i of INCIDENTS) expect(proseParts(i.happened).map((p) => p.text).join("")).toBe(i.happened.replaceAll("`", ""));
});
