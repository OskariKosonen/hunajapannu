import { describe, it, expect, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PickProvider from "../components/PickProvider";
import MapKey from "../components/figures/MapKey";
import WorldMap from "../components/figures/WorldMap";
import world from "../assets/world.json";
import { countryInProse } from "../lib/format";

describe("WorldMap", () => {
  const countries = [
    { country_iso: "NL", total: "2212843", unique_ips: "2594" },
    { country_iso: "BR", total: "50", unique_ips: "3" },
    { country_iso: "SG", total: "7", unique_ips: "1" },
  ];
  const map = () => render(<PickProvider><WorldMap countries={countries} total={9693828} /></PickProvider>);
  const slider = () => screen.getByRole("slider");
  const pick = () => new URLSearchParams(window.location.search).get("pick");
  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("marks the leading country, by name and not by colour alone, and reads out the one pointed at", () => {
    const { container } = map();
    expect(container.querySelector('[data-marker="NL"] text')).toHaveTextContent("Netherlands");
    expect(screen.getByText(/2,212,843 events from 2,594 addresses, 22\.8% of all\. Number 1 of 3\./)).toBeInTheDocument();
    fireEvent.pointerDown(container.querySelector('path[data-iso="BR"]'));
    expect(screen.getByText(/50 events from 3 addresses, under 0\.1% of all\./)).toBeInTheDocument();
    fireEvent.pointerDown(container.querySelector('path[data-iso="GL"]'));
    expect(screen.getByText(/No events from there/)).toBeInTheDocument();
  });

  it("is one slider to the keyboard, and Enter follows", () => {
    const { container } = map();
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(slider()).toHaveAttribute("aria-valuenow", "2");
    expect(slider().getAttribute("aria-valuetext")).toMatch(/^Brazil: 50 events/);
    fireEvent.keyDown(slider(), { key: "End" });
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    expect(slider()).toHaveAttribute("aria-valuenow", "3");
    fireEvent.keyDown(slider(), { key: "Enter" });
    expect(pick()).toBe("cc:SG");
    fireEvent.blur(slider());
    expect(container.querySelectorAll("[data-marker]")).toHaveLength(1);
    expect(container.querySelector('[data-marker="SG"]')).not.toBeNull();
  });

  it("follows a country that is pressed, but not one that sent nothing", () => {
    const { container } = map();
    fireEvent.click(container.querySelector('path[data-iso="GL"]'));
    expect(pick()).toBeNull();
    fireEvent.click(container.querySelector('path[data-iso="BR"]'));
    expect(pick()).toBe("cc:BR");
    fireEvent.click(container.querySelector('path[data-iso="BR"]'));
    expect(pick()).toBeNull();
  });

  it("shades by power of ten, and draws silent countries as an outline", () => {
    const { container } = map();
    const fill = (iso) => container.querySelector(`[data-iso="${iso}"]`).getAttribute("fill");
    expect(fill("NL")).toContain("--map-6");
    expect(fill("SG")).toContain("--map-1");
    expect(fill("GL")).toBe("none");
  });

  it("has a key that says how many countries each shade is", () => {
    render(<MapKey countries={countries} />);
    const steps = screen.getAllByRole("listitem");
    expect(steps[0]).toHaveTextContent("1,000,000+ or more1 country");
    expect(steps[5]).toHaveTextContent("under 1002 countries");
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
