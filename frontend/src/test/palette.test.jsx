import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { PAGES } from "../lib/pages";
import { searchSite } from "../lib/siteSearch";

const VIEWS = [
  { id: "overview", label: "Front page", question: "What does a break-in look like?" },
  { id: "who", label: "Who attacks", question: "Who is attacking?" },
  { id: "guess", label: "What they try", question: "What do they try first?" },
  { id: "inside", label: "What they do", question: "What do they do once they are in?" },
  { id: "left", label: "What they leave", question: "What do they leave behind?" },
  { id: "running", label: "How it runs", question: "How is this built and kept running?" },
  { id: "try", label: "Try it", question: "What is it like to break in?" },
  // Stands for a view another change adds to the shell's list.
  { id: "engineering", label: "Engineering" },
];
const TECHNIQUES = [
  { id: "T1105", name: "Ingress Tool Transfer (T1105)", description: "wget/curl/scp drops" },
  { id: "T1082", name: "System Info Discovery (T1082)", description: "uname/lscpu/proc snooping" },
];
const site = { views: VIEWS, techniques: TECHNIQUES };
const search = (q) => searchSite(q, site);
const first = (q) => search(q)[0].items[0];
const labels = (q) => search(q).flatMap((g) => g.items.map((i) => i.label));
const HASH = "080a3be3e1e9ff3b2185bfbb673211b4b3dacb237e783aef80817fec7ce59362";

describe("searchSite", () => {
  it("lists every view, the main tools and the techniques before anything is typed", () => {
    expect(search("").map((g) => g.id)).toEqual(["views", "places", "techniques"]);
    expect(labels("").slice(0, VIEWS.length)).toEqual(VIEWS.map((v) => v.label));
    expect(labels("")).toEqual(expect.arrayContaining(["Password check", "Incidents", "Public API"]));
    expect(labels("").slice(-2)).toEqual(["Brings in tools from elsewhere", "Looks up system details"]);
  });

  it("puts an address first, however it was pasted", () => {
    const [group] = search("1.2.3[.]4:22");
    expect(group.id).toBe("address");
    expect(group.items[0].params).toEqual({ ip: "1.2.3.4", session: null });
  });

  it("matches the start of a word before the middle of one", () => {
    expect(first("front").label).toBe("Front page");
    expect(first("eng").label).toBe("Engineering");
    expect(first("runs").label).toBe("How it runs");
  });

  it.each([
    ["incident", "Incidents", "running", "incidents"],
    ["outage", "Incidents", "running", "incidents"],
    ["password check", "Password check", "guess", "check"],
    ["check my password", "Password check", "guess", "check"],
    ["ip check", "IP address check", "who", "check"],
    ["export", "Export the data", "running", "data"],
    ["ioc", "Export the data", "running", "data"],
    ["api", "Public API", "running", "api"],
    ["status", "Is it working right now?", "running", "now"],
    ["raspberry pi", "How the pipeline works", "running", "pipeline"],
    ["botnet", "Botnet peers", "who", "peers"],
    ["live", "The latest events", null, "now"],
  ])("finds %j", (q, label, view, anchor) => {
    const item = search(q).flatMap((g) => g.items).find((i) => i.kind !== "view");
    expect(item).toMatchObject({ label, anchor, params: { view, ip: null, cmd: null, tag: null } });
  });

  it("finds the simulated shell by what it is", () => {
    expect(labels("simulated shell")[0]).toBe("Try breaking in yourself");
    expect(first("try it").params.view).toBe("try");
  });

  it("finds the author, and how to reach him", () => {
    expect(first("oskari")).toMatchObject({ kind: "author", label: "Oskari Kosonen" });
    const items = search("contact").flatMap((g) => g.items);
    expect(items[0].kind).toBe("author");
    expect(items.find((i) => i.label === "LinkedIn").href).toMatch(/^https:\/\/www\.linkedin\.com\//);
    expect(first("github").href).toMatch(/^https:\/\/github\.com\//);
  });

  it("lists the incidents one by one, and finds one by its words", () => {
    const found = search("incidents").find((g) => g.id === "incidents").items;
    expect(found).toHaveLength(7);
    expect(found.at(-1).label).toBe("Twelve days without data");
    expect(search("cowrie").some((g) => g.id === "incidents")).toBe(false);
    const [disk] = search("full disk").find((g) => g.id === "incidents").items;
    expect(disk).toMatchObject({ anchor: "incident-disk-full", detail: "22 Oct to 3 Nov 2026", params: { view: "running" } });
  });

  it("sends a hash to the files", () => {
    expect(first(HASH)).toMatchObject({ kind: "file", anchor: "files", params: { view: "left", file: HASH, cmd: null } });
    expect(first(` ${HASH.toUpperCase()} `).params.file).toBe(HASH);
    expect(search(HASH.slice(0, 12)).at(-1).items.at(-1)).toMatchObject({ kind: "file", detail: "Search files" });
    for (const q of ["deadbeef", "123456789", "facade"]) expect(search(q).flatMap((g) => g.items).some((i) => i.kind === "file"), q).toBe(false);
  });

  it("sends the name of a network to the networks", () => {
    expect(first("digitalocean")).toMatchObject({ kind: "network", anchor: "networks", params: { view: "who", origins: "asn", asn: "digitalocean" } });
    expect(first("AWS").params.asn).toBe("amazon");
    expect(first("AS14061").params.asn).toBe("14061");
    expect(first("Techoff Hosting").kind).toBe("network");
    // Not a name it knows: offered, after what it more likely is.
    const items = search("railnet").find((g) => g.id === "search").items;
    expect(items.map((i) => i.kind)).toEqual(["commands", "credentials", "network"]);
    expect(labels("rm -rf / | sh").length).toBe(2);
  });

  it("finds a technique by code, by either name and by what it looks like", () => {
    for (const q of ["t1105", "ingress", "brings in", "wget"]) {
      const item = search(q).find((g) => g.id === "techniques")?.items[0];
      expect(item, q).toMatchObject({ detail: "T1105", params: { view: "inside", tag: "T1105", cmd: null } });
    }
  });

  it("puts the search first when a technique only mentions the word", () => {
    expect(search("wget").map((g) => g.id)).toEqual(["search", "techniques"]);
    expect(search("t1105").map((g) => g.id)).toEqual(["techniques", "search"]);
    expect(first("ls").kind).toBe("commands");
  });

  it("always offers a search of commands and credentials, in the parameters those views read", () => {
    const { items } = search(" root ").find((g) => g.id === "search");
    expect(items[0].params).toMatchObject({ view: "inside", cmd: "root", tag: null, cred: null, ip: null, session: null });
    expect(items[1].params).toMatchObject({ view: "guess", cred: "root", cmd: null });
  });

  it("opens a country on the map and a payload on its servers", () => {
    const first = (q) => search(q).flatMap((g) => g.items).find((i) => ["country", "file"].includes(i.kind));
    expect(first("netherlands")).toMatchObject({ label: "Netherlands", params: { view: "who", pick: "cc:NL" }, anchor: "map" });
    expect(first("german").params.pick).toBe("cc:DE");
    expect(first("loader.sh")).toMatchObject({ params: { view: "left", pick: "name:loader.sh" }, anchor: "servers" });
    expect(first("uname -a")).toBeUndefined();
  });

  it("treats a query as text, not as a pattern", () => {
    for (const q of ["a(b[", "\\", "constructor", "__proto__", "?"]) expect(() => search(q), q).not.toThrow();
    expect(labels("a(b[")).toEqual(["a(b[", "a(b["]);
  });

  it("gives every result an id of its own", () => {
    for (const q of ["", "incident", "a", "password", "digitalocean", HASH]) {
      const ids = search(q).flatMap((g) => g.items.map((i) => i.id));
      expect(new Set(ids).size, q).toBe(ids.length);
    }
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
    expect(views.map((o) => o.textContent)).toEqual(PAGES.map((p) => `${p.label}${p.question}`));

    expect(highlighted()).toHaveTextContent("Front page");
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    expect(highlighted()).toHaveTextContent("Who attacks");
    expect(highlighted()).toHaveAttribute("aria-selected", "true");
    expect(input()).toHaveFocus();
    fireEvent.keyDown(input(), { key: "ArrowUp" });
    fireEvent.keyDown(input(), { key: "ArrowUp" }); // wraps to the last option
    expect(highlighted()).toBe(screen.getAllByRole("option").at(-1));
  });

  it("goes to a view on Enter", async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    typeIn("leave");
    fireEvent.keyDown(input(), { key: "Enter" });
    await waitFor(() => expect(window.location.search).toBe("?view=left"));
    expect(palette()).toBeNull();
    expect(screen.getByRole("link", { name: "What they leave" })).toHaveAttribute("aria-current", "page");
  });

  it("searches commands in a view that is already open", async () => {
    // The view holds its own copy of ?cmd=, so changing the address bar alone
    // would leave the old list on screen.
    window.history.replaceState(null, "", "/?view=commands&cmd=old&tag=T1105");
    render(<App />);
    await screen.findByRole("searchbox");
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    typeIn("busybox");
    fireEvent.click(screen.getByRole("option", { name: /search commands for busybox/i }));
    expect(window.location.search).toBe("?view=inside&cmd=busybox");
    expect(await screen.findByRole("searchbox")).toHaveValue("busybox");
    await waitFor(() => expect(requested.some((u) => u.includes("/commands") && u.includes("search=busybox"))).toBe(true));
  });

  it("opens the page of an address", async () => {
    window.history.replaceState(null, "", "/?view=who");
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    typeIn("8.8.4.4");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(new URLSearchParams(window.location.search).get("ip")).toBe("8.8.4.4");
    expect(await screen.findByText("Who is 8.8.4.4?")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1, name: /has never been here/ })).toBeInTheDocument();
  });

  it("filters commands by technique", async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    await screen.findByRole("option", { name: /brings in tools from elsewhere/i });
    typeIn("T1105");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(window.location.search).toBe("?view=inside&tag=T1105");
  });

  it("holds the page still while it is open", async () => {
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(input(), { key: "Escape" });
    await waitFor(() => expect(palette()).toBeNull());
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("ends above a phone's keyboard", () => {
    const area = Object.assign(new EventTarget(), { offsetTop: 0, height: 800 });
    vi.stubGlobal("visualViewport", area);
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<App />);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(palette()).toHaveStyle({ height: "800px" });
    area.height = 430;
    act(() => void area.dispatchEvent(new Event("resize")));
    expect(palette()).toHaveStyle({ height: "430px" });
    vi.unstubAllGlobals();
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
