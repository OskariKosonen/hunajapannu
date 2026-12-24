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
