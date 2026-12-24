import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import ErrorBoundary from "../components/common/ErrorBoundary";
import CommandsTable from "../components/CommandsTable";
import CommandText from "../components/CommandText";
import TechniqueList from "../components/TechniqueList";
import PasswordCheck from "../components/PasswordCheck";
import { describeProbe } from "../lib/probeRules";
import { sha256Hex } from "../lib/passwords";

describe("ErrorBoundary", () => {
  it("contains a crashing panel and leaves siblings rendered", () => {
    const Boom = () => { throw new Error("kaboom"); };
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <div>
        <ErrorBoundary name="Top commands"><Boom /></ErrorBoundary>
        <p>sibling survived</p>
      </div>
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not show this part: Top commands.");
    expect(screen.getByText("sibling survived")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("offers a reload when a part's file did not arrive", () => {
    // React keeps the failed download, so trying again in place cannot work.
    const Gone = () => { throw new TypeError("Failed to fetch dynamically imported module: /assets/WhoPage-1.js"); };
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ErrorBoundary name="Who attacks"><Gone /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent("This part did not load: Who attacks.");
    expect(screen.getByRole("button", { name: "Load the page again" })).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("renders children untouched when nothing throws", () => {
    render(<ErrorBoundary name="X"><p>fine</p></ErrorBoundary>);
    expect(screen.getByText("fine")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("CommandsTable", () => {
  const answer = (rows, more = {}) => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ rows, total: rows.length, ...more }) }));
  };
  afterEach(() => { window.history.replaceState(null, "", "/"); });

  it("says what a command does first, and shows the command under it", async () => {
    answer([{ command: "uname -a", total: 91383, unique_ips: 325, tags: ["T1082"] }]);
    render(<CommandsTable />);
    const row = (await screen.findByText("uname -a")).closest("tr");
    expect(row).toHaveTextContent(/^Asks for the system's name, version and processor type\s*uname -a/);
    expect(within(row).getByText("91,383")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Looks up system details" })).toHaveAttribute("href", "/?tag=T1082");
    expect(within(row).getByText("T1082")).toBeInTheDocument();
  });

  it("explains the chosen technique on the page, and lets go of it", async () => {
    window.history.replaceState(null, "", "/?tag=T1105&cmd=x");
    answer([]);
    render(<CommandsTable />);
    expect(screen.getByText(/Uses a download program/)).toBeInTheDocument();
    expect(await screen.findByText("None of the most run commands matches that.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show every technique" }));
    expect(window.location.search).toBe("?cmd=x");
  });

  it("never asks for the classes that are not commands", async () => {
    window.history.replaceState(null, "", "/?tag=all&class=all");
    answer([]);
    render(<CommandsTable />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(String(global.fetch.mock.calls)).not.toMatch(/class=/);
  });

  it("survives rows the API sent without a tags array", async () => {
    // Guards the class of bug that used to blank the page: an unexpected shape.
    answer([{ command: "ls", total: 1, unique_ips: 1 }]);
    render(<CommandsTable />);
    expect(await screen.findByText("ls")).toBeInTheDocument();
  });
});

describe("CommandText", () => {
  it("folds a long command, past the path it starts by setting", () => {
    const command = `export PATH=/usr/bin:/bin:$PATH; uptime; ${"echo a; ".repeat(40)}`;
    render(<CommandText command={command} />);
    expect(screen.getByText(/^… uptime; echo a/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Show all \d+ characters$/ }));
    expect(screen.getByText(/^export PATH=/)).toBeInTheDocument();
  });

  it("leaves out serial numbers", () => {
    render(<CommandText command="echo RUN_1775216954_1_2_3_4_END" />);
    expect(screen.getByText("echo RUN_…_END")).toBeInTheDocument();
  });
});

describe("TechniqueList", () => {
  const techniques = [
    { id: "T1490", name: "Impact (T1490)", description: "d" },
    { id: "T1105", name: "Ingress Tool Transfer (T1105)", description: "d" },
    { id: "T9999", name: "Something New (T9999)", description: "not known here yet" },
  ];

  it("puts the plain name first, explains it, and links only what matches something", () => {
    render(<TechniqueList techniques={techniques} counts={{ T1490: 1, T1105: 0, T9999: 3 }} active="T1490" />);
    const link = screen.getByRole("link", { name: /^Deletes or overwrites T1490/ });
    expect(link).toHaveAttribute("aria-current", "true");
    expect(link).toHaveTextContent("Deletes folders, unlocks protected files");
    expect(screen.queryByRole("link", { name: /T1105/ })).toBeNull();
    expect(screen.getByRole("link", { name: /^Something New T9999/ })).toHaveTextContent("Not known here yet.");
  });
});

describe("describeProbe", () => {
  it("leads with the most telling check and lists the rest", () => {
    expect(describeProbe(["cpu-inspection", "uptime-inspection", "virt-detection-tool"])).toEqual({
      title: "Runs a program that can tell a virtual machine from a real one",
      also: "It also looks at the processor and how long it has run.",
    });
  });
  it("copes with ordinary checks alone, and with a rule it does not know", () => {
    expect(describeProbe(["cpu-inspection", "memory-inspection"]).title).toBe("Looks at the processor and the memory, all at once");
    expect(describeProbe(["new-rule"]).title).toBe("new-rule");
    expect(describeProbe().title).toBe("Looks like a check");
  });
});

describe("PasswordCheck", () => {
  it("does not show one password's answer under another", async () => {
    let answer;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => (answer = resolve))));
    const hash = await sha256Hex("123456");
    render(<PasswordCheck endpoint="/range" />);
    fireEvent.click(screen.getByRole("button", { name: "123456" }));
    await waitFor(() => expect(answer).toBeDefined());
    fireEvent.change(screen.getByLabelText("Password to check"), { target: { value: "another" } });
    await act(async () => {
      answer({ ok: true, status: 200, json: async () => ({ results: [{ suffix: hash.slice(3), pairs: 1, attempts: 42, usernames: ["root"] }] }) });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByText(/Seen 42 times/)).toBeNull();
  });

  // sha256("123456") = 8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92
  const HASH = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";
  const props = {
    endpoint: "/api/public/cowrie/passwords/range",
  };

  const typeAndCheck = async (value) => {
    fireEvent.change(screen.getByLabelText(/password to check/i), { target: { value } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  };

  // No crypto stub: the test environment has real WebCrypto, so these
  // exercise the actual SHA-256 and the real prefix/suffix split rather than
  // a mock that would happily agree with a broken implementation.
  afterEach(() => { vi.restoreAllMocks(); });

  it("sends only the hash prefix, never the password", async () => {
    // The entire premise of the feature. If this regresses it becomes a
    // credential-harvesting form.
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ prefix: "8d9", results: [] }) })
    );
    global.fetch = fetchMock;

    render(<PasswordCheck {...props} />);
    await typeAndCheck("123456");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const url = String(fetchMock.mock.calls[0][0]);
    // 3 characters, not 5: at this corpus size a 5-char prefix returned
    // exactly one hash, so the anonymity set was the caller alone.
    expect(url).toBe("/api/public/cowrie/passwords/range/8d9");
    expect(url).not.toContain("123456");
    // No body, no second argument carrying one.
    expect(fetchMock.mock.calls[0][1]).toBeUndefined();
  });

  it("reports a match found in the returned range", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          prefix: "8d9",
          results: [{ suffix: HASH.slice(3), pairs: 3, attempts: 4812, usernames: ["root", "admin"] }],
        }),
      })
    );
    render(<PasswordCheck {...props} />);
    await typeAndCheck("123456");
    expect(await screen.findByText(/seen 4,812 times/i)).toBeInTheDocument();
    expect(screen.getByText("root")).toBeInTheDocument();
  });

  it("says so when the prefix comes back with no matching suffix", async () => {
    // The server answers identically whether or not the password is present;
    // only the local suffix comparison decides.
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          prefix: "8d9",
          results: [{ suffix: "a".repeat(61), pairs: 1, attempts: 1, usernames: ["x"] }],
        }),
      })
    );
    render(<PasswordCheck {...props} />);
    await typeAndCheck("123456");
    expect(await screen.findByText(/no bot has tried it here/i)).toBeInTheDocument();
  });

  it("surfaces a failed lookup instead of implying the password is safe", async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
    render(<PasswordCheck {...props} />);
    await typeAndCheck("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(/API error 500/);
    expect(screen.queryByText(/no bot has tried it here/i)).toBeNull();
  });

  it("masks the field by default and can reveal it", () => {
    render(<PasswordCheck {...props} />);
    const input = screen.getByLabelText(/password to check/i);
    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: /show/i }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("warns against entering a password actually in use", () => {
    render(<PasswordCheck {...props} />);
    expect(screen.getByText(/don't type a password you currently use/i)).toBeInTheDocument();
  });

  it("asks for a password instead of sending an empty one", () => {
    global.fetch = vi.fn();
    render(<PasswordCheck {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/password to check/i)).toHaveFocus();
  });

  it("shows what would be sent while it is typed, before anything is", async () => {
    global.fetch = vi.fn();
    render(<PasswordCheck {...props} />);
    fireEvent.change(screen.getByLabelText(/password to check/i), { target: { value: "123456" } });
    expect(await screen.findByText(/^This is sent/)).toHaveTextContent("This is sent: 8d9. The other 61 characters stay here.");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("checks an example at a press", async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [] }) }));
    render(<PasswordCheck {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "123456" }));
    expect(await screen.findByText(/no bot has tried it here/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password to check/i)).toHaveValue("123456");
  });
});
