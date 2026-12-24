import { describe, it, expect, vi, beforeEach } from "vitest";
import { reloadOnce } from "../lib/lazyView";

describe("a page file that is gone after a deploy", () => {
  const gone = new Error("Failed to fetch dynamically imported module");
  beforeEach(() => window.sessionStorage.clear());

  it("loads the site again, once", () => {
    const reload = vi.fn();
    reloadOnce(gone, { now: 1_000_000, reload });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(() => reloadOnce(gone, { now: 1_030_000, reload })).toThrow(gone);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does so again after the next deploy", () => {
    const reload = vi.fn();
    reloadOnce(gone, { now: 1_000_000, reload });
    reloadOnce(gone, { now: 5_000_000, reload });
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not throw away the page of someone who is offline", () => {
    const reload = vi.fn();
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(() => reloadOnce(gone, { reload })).toThrow(gone);
    expect(reload).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("scrolling to the place a search result names", () => {
  it("is not called off by the key press that chose it", async () => {
    const { scrollWhenReady } = await import("../lib/nav");
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    let target = null;
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    // As on the site: from a handler further in, with the event still to
    // reach the window.
    document.body.addEventListener("keydown", () => scrollWhenReady(() => target), { once: true });
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    target = 900;
    await vi.waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: "instant" }));
    vi.restoreAllMocks();
  });
});
