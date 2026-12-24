import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import FindingsPanel from "../components/FindingsPanel";
import WorldMap from "../components/WorldMap";
import world from "../assets/world.json";
import { clientFinding, commandFinding, concentrationFinding, findingsFrom, passwordFinding } from "../lib/findings";
import { countryInProse } from "../lib/format";

const text = (f) => f.parts.map((p) => p.strong ?? p).join("");

describe("findings", () => {
  it("reads as a sentence with its denominator", () => {
    expect(text(concentrationFinding({ networks: 4151, thresholds: [{ share: 0.5, networks: 9 }] }))).toBe(
      "9 of 4,151 networks sent half of all attacks."
    );
    expect(text(passwordFinding({ attempts: 1948631, kinds: { same: 348380 } }))).toMatch(/^18% of login attempts/);
    expect(text(commandFinding([{ command: "uname -s -v -n -r -m", total: "358893" }]))).toMatch(/^358,893 times, a bot/);
  });

  it("picks the client fingerprint seen from the most addresses, whatever the order", () => {
    const f = clientFinding({ days: 30, hassh: [{ ips: 40, countries: 9 }, { ips: 693, countries: 80 }] });
    expect(text(f)).toBe("693 addresses in 80 countries used an identical SSH client in the past 30 days.");
  });

  it("says nothing when the numbers are missing or too small to mean anything", () => {
    expect(findingsFrom({})).toEqual([]);
    expect(concentrationFinding({ networks: 1, thresholds: [{ share: 0.5, networks: 1 }] })).toBeNull();
    expect(passwordFinding({ attempts: 4, kinds: { same: 1 } })).toBeNull();
    expect(clientFinding({ days: 30, hassh: [] })).toBeNull();
  });

  it("does not describe some other command as uname", () => {
    expect(commandFinding([{ command: "cat /proc/uptime", total: 50000 }])).toBeNull();
  });
});

describe("FindingsPanel", () => {
  it("links each finding to the view it came from", () => {
    const onNavigate = vi.fn();
    const findings = findingsFrom({ concentration: { networks: 4151, thresholds: [{ share: 0.5, networks: 9 }] } });
    render(<FindingsPanel findings={findings} loading={false} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Origins" }));
    expect(onNavigate).toHaveBeenCalledWith("origins");
  });

  it("takes no space when there is nothing to say", () => {
    const { container } = render(<FindingsPanel findings={[]} loading={false} onNavigate={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("WorldMap", () => {
  const countries = [
    { country_iso: "NL", total: "2212843", unique_ips: "2594" },
    { country_iso: "SG", total: "50", unique_ips: "1" },
  ];

  it("names the leading country, and the one being pointed at", () => {
    const { container } = render(<WorldMap countries={countries} total={9693828} />);
    expect(screen.getByText(/most of all from the Netherlands/)).toBeInTheDocument();

    fireEvent.pointerDown(container.querySelector('[data-iso="NL"]'));
    expect(screen.getByText(/2,212,843 attacks from 2,594 addresses, 22\.8% of all/)).toBeInTheDocument();
    fireEvent.pointerDown(container.querySelector('[data-iso="SG"]'));
    expect(screen.getByText(/50 attacks from 1 address,/)).toBeInTheDocument();
    fireEvent.pointerDown(container.querySelector('[data-iso="GL"]'));
    expect(screen.getByText(/no attacks recorded/)).toBeInTheDocument();
  });

  it("shades by magnitude and leaves silent countries blank", () => {
    const { container } = render(<WorldMap countries={countries} total={9693828} />);
    const fill = (iso) => container.querySelector(`[data-iso="${iso}"]`).getAttribute("fill");
    expect(fill("NL")).toContain("/ 1)");
    expect(fill("SG")).toContain("/ 0.14)");
    expect(fill("GL")).toContain("--surface-3");
  });

  it("has no outline streaking across the whole map", () => {
    // Russia and Fiji cross the 180th meridian. Drawn naively, one segment
    // spans the map; no real border segment is anywhere near this long.
    for (const [iso, d] of Object.entries(world.shapes)) {
      for (const ring of d.split("z").filter(Boolean)) {
        const steps = ring.slice(ring.indexOf("l") + 1).split(" ").map(Number);
        for (let i = 0; i < steps.length; i += 2) expect(Math.abs(steps[i]), iso).toBeLessThan(200);
      }
    }
  });
});

describe("countryInProse", () => {
  it("adds the article English wants mid-sentence", () => {
    expect(countryInProse("NL")).toBe("the Netherlands");
    expect(countryInProse("CN")).toBe("China");
    expect(countryInProse(null)).toBe("Unknown");
  });
});
