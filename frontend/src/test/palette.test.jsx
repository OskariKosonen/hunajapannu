import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { searchSite } from "../lib/siteSearch";

const VIEWS = [
  { id: "overview", label: "Overview" },
  { id: "activity", label: "Live activity" },
  { id: "commands", label: "Commands" },
  // Stands for a view another change adds to the shell's list.
  { id: "engineering", label: "Engineering" },
];
const TECHNIQUES = [
  { id: "T1105", name: "Ingress Tool Transfer (T1105)", description: "wget/curl/scp drops" },
  { id: "T1082", name: "System Info Discovery (T1082)", description: "uname/lscpu/proc snooping" },
];
const site = { views: VIEWS, techniques: TECHNIQUES };
const search = (q) => searchSite(q, site);
const labels = (q) => search(q).flatMap((g) => g.items.map((i) => i.label));

describe("searchSite", () => {
  it("lists every view and technique before anything is typed", () => {
    expect(search("").map((g) => g.id)).toEqual(["views", "techniques"]);
    expect(labels("")).toEqual([...VIEWS.map((v) => v.label), "Ingress Tool Transfer", "System Info Discovery"]);
  });

  it("puts an address first, however it was pasted", () => {
    const [first] = search("1.2.3[.]4:22");
    expect(first.id).toBe("address");
    expect(first.items[0].params).toEqual({ ip: "1.2.3.4", session: null });
  });

  it("matches the start of a word before the middle of one", () => {
    expect(labels("comm")[0]).toBe("Commands");
    expect(labels("activ")[0]).toBe("Live activity");
    expect(labels("eng")[0]).toBe("Engineering");
    // "Disc-overy" has it too, but only "Overview" starts with it.
    expect(labels("over")).toEqual(["Overview", "System Info Discovery", "over", "over"]);
  });

  it("finds a technique by id, by name and by what it looks like", () => {
    for (const q of ["t1105", "ingress", "wget"]) {
      const item = search(q).find((g) => g.id === "techniques")?.items[0];
      expect(item?.params, q).toMatchObject({ view: "commands", tag: "T1105", cmd: null });
    }
  });

  it("puts the search first when a technique only mentions the word", () => {
    expect(search("wget").map((g) => g.id)).toEqual(["search", "techniques"]);
    expect(search("t1105").map((g) => g.id)).toEqual(["techniques", "search"]);
  });

  it("always offers a search of commands and credentials, in the parameters those views read", () => {
    const { items } = search(" root ").find((g) => g.id === "search");
    expect(items[0].params).toMatchObject({ view: "commands", cmd: "root", tag: null, cred: null, ip: null, session: null });
    expect(items[1].params).toMatchObject({ view: "credentials", cred: "root", cmd: null });
  });

  it("treats a query as text, not as a pattern", () => {
    expect(() => search("a(b[")).not.toThrow();
    expect(labels("a(b[")).toEqual(["a(b[", "a(b["]);
  });
});

describe("CommandPalette", () => {
  let requested;
  beforeEach(() => {
    requested = [];
    window.history.replaceState(null, "", "/");
    vi.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = vi.fn((url) => {
      const u = String(url);
      requested.push(u);
      if (u.includes("/ips/")) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, status: 200, json: async () => (u.includes("/mitre") ? TECHNIQUES : []) });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const palette = () => screen.queryByRole("dialog", { name: "Search the site" });
  const input = () => screen.getByRole("combobox", { name: "Search the site" });
  const typeIn = (value) => fireEvent.change(input(), { target: { value } });
  const highlighted = () => document.getElementById(input().getAttribute("aria-activedescendant"));

  it("opens on Ctrl+K, Cmd+K, / and the button in the header", async () => {
    render(<App />);
    for (const open of [
      () => fireEvent.keyDown(document.body, { key: "k", ctrlKey: true }),
      () => fireEvent.keyDown(document.body, { key: "k", metaKey: true }),
      // Shift+7 on a Finnish keyboard.
      () => fireEvent.keyDown(document.body, { key: "/", shiftKey: true }),
      () => fireEvent.click(screen.getByRole("button", { name: "Search the site" })),
    ]) {
      open();
      expect(palette()).toBeInTheDocument();
      expect(input()).toHaveFocus();
      fireEvent.keyDown(input(), { key: "Escape" });
      await waitFor(() => expect(palette()).toBeNull());
    }
  });

  it("leaves / alone in a text field", async () => {
    window.history.replaceState(null, "", "/?view=commands");
    render(<App />);
    const field = await screen.findByRole("searchbox");
    expect(fireEvent.keyDown(field, { key: "/" })).toBe(true); // not prevented: the slash is typed
    expect(palette()).toBeNull();
    fireEvent.keyDown(field, { key: "k", ctrlKey: true });
    expect(palette()).toBeInTheDocument();
  });

  it("lists the app's own views and moves through them with the arrows", () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    const views = within(screen.getByRole("group", { name: "Go to" })).getAllByRole("option");
    expect(views.map((o) => o.textContent)).toEqual(screen.getAllByRole("tab").map((t) => t.textContent));

    expect(highlighted()).toHaveTextContent("Overview");
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(highlighted()).toHaveTextContent("Live activity");
    expect(highlighted()).toHaveAttribute("aria-selected", "true");
    expect(input()).toHaveFocus();
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    fireEvent.keyDown(input(), { key: "ArrowUp" }); // wraps to the last option
    expect(highlighted()).toBe(screen.getAllByRole("option").at(-1));
  });

  it("goes to a view on Enter", async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    typeIn("malw");
    fireEvent.keyDown(input(), { key: "Enter" });
    await waitFor(() => expect(window.location.search).toBe("?view=malware"));
    expect(palette()).toBeNull();
    expect(screen.getByRole("tab", { name: "Malware" })).toHaveAttribute("aria-selected", "true");
  });

  it("searches commands in a view that is already open", async () => {
    // The view holds its own copy of ?cmd=, so changing the address bar alone
    // would leave the old list on screen.
    window.history.replaceState(null, "", "/?view=commands&cmd=old&tag=T1105");
    render(<App />);
    await screen.findByRole("searchbox");
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    typeIn("busybox");
    fireEvent.click(screen.getByRole("option", { name: /busybox.*search commands/i }));
    expect(window.location.search).toBe("?view=commands&cmd=busybox");
    expect(await screen.findByRole("searchbox")).toHaveValue("busybox");
    await waitFor(() => expect(requested.some((u) => u.includes("/commands") && u.includes("search=busybox"))).toBe(true));
  });

  it("looks up an address over the view it was opened from", async () => {
    window.history.replaceState(null, "", "/?view=botnet");
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    typeIn("8.8.4.4");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(await screen.findByRole("dialog", { name: "Attacker profile" })).toBeInTheDocument();
    expect(window.location.search).toBe("?view=botnet&ip=8.8.4.4");
    expect(await screen.findByText(/has never connected/)).toBeInTheDocument();
  });

  it("filters commands by technique", async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    await screen.findByRole("option", { name: /ingress tool transfer/i });
    typeIn("T1105");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(window.location.search).toBe("?view=commands&tag=T1105");
  });

  it("closes one layer at a time when opened over a drawer", async () => {
    window.history.replaceState(null, "", "/?ip=8.8.4.4");
    render(<App />);
    await screen.findByRole("dialog", { name: "Attacker profile" });
    fireEvent.keyDown(document.body, { key: "/" });
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    fireEvent.keyDown(input(), { key: "Escape" });
    await waitFor(() => expect(palette()).toBeNull());
    expect(screen.getByRole("dialog", { name: "Attacker profile" })).toBeInTheDocument();
    // The page is still held: a dialog is open.
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("keeps Tab inside and gives focus back", async () => {
    render(<App />);
    const opener = screen.getByRole("button", { name: "Search the site" });
    opener.focus();
    fireEvent.click(opener);
    const close = screen.getByRole("button", { name: "Close search" });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(input()).toHaveFocus();
    fireEvent.keyDown(input(), { key: "Tab", shiftKey: true });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
