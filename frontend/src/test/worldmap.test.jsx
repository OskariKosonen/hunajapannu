import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import WorldMap from "../components/WorldMap";
import world from "../assets/world.json";
import { countryInProse } from "../lib/format";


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
