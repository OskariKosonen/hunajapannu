import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { TECHNIQUES, techniqueInfo } from "../lib/techniqueNames";

describe("techniqueInfo", () => {
  it("names every technique the API can return", () => {
    // Read as text: loading the module needs the backend's packages.
    const ids = [...readFileSync("../backend/lib/mitre.js", "utf8").matchAll(/\{ id: '(T[\d.]+)'/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(5);
    expect(Object.keys(TECHNIQUES).sort()).toEqual([...new Set(ids)].sort());
  });
  it("keeps to one plain sentence, without the code in the name", () => {
    for (const id of Object.keys(TECHNIQUES)) {
      const { name, explanation } = techniqueInfo(id);
      expect(name, id).not.toMatch(/T\d|[.]$/);
      expect(explanation, id).toMatch(/^[A-Z].*\.$/);
      expect(explanation, id).not.toMatch(/\. [A-Z]/);
    }
  });
  it("falls back to what the API says about one it does not know", () => {
    expect(techniqueInfo("T1496", { name: "Resource Hijacking (T1496)", description: "mining on borrowed machines" })).toEqual({
      id: "T1496", name: "Resource Hijacking", explanation: "Mining on borrowed machines.",
    });
    expect(techniqueInfo("T1496")).toEqual({ id: "T1496", name: "T1496", explanation: "" });
    expect(techniqueInfo("toString")).toMatchObject({ name: "toString" });
  });
});
