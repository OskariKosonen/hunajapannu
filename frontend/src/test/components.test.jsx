import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import ErrorBoundary from "../components/common/ErrorBoundary";
import CommandsPanel from "../components/CommandsPanel";
import PasswordCheck from "../components/PasswordCheck";

const noop = () => {};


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
    expect(screen.getByRole("alert")).toHaveTextContent("Top commands failed to render");
    expect(screen.getByText("sibling survived")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("renders children untouched when nothing throws", () => {
    render(<ErrorBoundary name="X"><p>fine</p></ErrorBoundary>);
    expect(screen.getByText("fine")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("CommandsPanel", () => {
  const props = {
    commands: [{ command: "rm -rf /", total: 5, unique_ips: 2, tags: ["T1490"] }],
    commandsError: "", commandsLoading: false, commandsTotal: 1,
    commandFilter: "all", setCommandFilter: noop,
    commandTagCounts: { T1490: 1, T1105: 0 },
    mitreSignatures: [
      { id: "T1490", name: "Impact (T1490)", description: "d", badgeColor: "" },
      { id: "T1105", name: "Ingress (T1105)", description: "d", badgeColor: "" },
    ],
    mitreById: { T1490: { id: "T1490", name: "Impact (T1490)", badgeColor: "" } },
    search: "", onSearch: noop, pageSize: 100,
  };

  it("tags rows from the ids the API returns", () => {
    const { container } = render(<CommandsPanel {...props} />);
    expect(screen.getByText("rm -rf /")).toBeInTheDocument();
    const row = container.querySelector("tbody tr");
    expect(within(row).getByText("Impact")).toBeInTheDocument();
    expect(within(row).getByText("T1490")).toBeInTheDocument();
  });

  it("disables technique chips that match nothing", () => {
    render(<CommandsPanel {...props} />);
    expect(screen.getByRole("button", { name: /Ingress \(T1105\), 0 commands/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Impact \(T1490\), 1 command$/ })).toBeEnabled();
  });

  it("separates thousands in the counts", () => {
    render(<CommandsPanel {...props} commands={[{ command: "uname -a", total: 91383, unique_ips: 325, tags: [] }]} />);
    expect(screen.getByText("91,383")).toBeInTheDocument();
  });

  it("explains an empty result differently when a filter is active", () => {
    render(<CommandsPanel {...props} commands={[]} commandFilter="T1105" />);
    expect(screen.getByText(/no commands match the current search or filter/i)).toBeInTheDocument();
  });

  it("survives rows the API sent without a tags array", () => {
    // Guards the class of bug that used to blank the page: an unexpected shape.
    render(<CommandsPanel {...props} commands={[{ command: "ls", total: 1, unique_ips: 1 }]} />);
    expect(screen.getByText("ls")).toBeInTheDocument();
  });
});

describe("PasswordCheck", () => {
  // sha256("123456") = 8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92
  const HASH = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";
  const props = {
    endpoint: "/api/public/cowrie/passwords/range",
    uniqueCredCount: 203819,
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
    expect(await screen.findByText(/not in this corpus/i)).toBeInTheDocument();
  });

  it("surfaces a failed lookup instead of implying the password is safe", async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
    render(<PasswordCheck {...props} />);
    await typeAndCheck("123456");
    expect(await screen.findByRole("alert")).toHaveTextContent(/API error 500/);
    expect(screen.queryByText(/not in this corpus/i)).toBeNull();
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

  it("will not submit an empty value", () => {
    global.fetch = vi.fn();
    render(<PasswordCheck {...props} />);
    expect(screen.getByRole("button", { name: /^check$/i })).toBeDisabled();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe("TopMalwarePanel", () => {
  const base = { downloadsError: "", downloadsLoading: false, downloadsTotal: 1, search: "", onSearch: noop, pageSize: 50 };

  it("drops the size column when no sample has a size", async () => {
    const { default: TopMalwarePanel } = await import("../components/TopMalwarePanel");
    const { rerender } = render(<TopMalwarePanel {...base} downloads={[{ sha256: "ab", size_bytes: null }]} />);
    expect(screen.queryByRole("columnheader", { name: "Size" })).toBeNull();
    rerender(<TopMalwarePanel {...base} downloads={[{ sha256: "ab", size_bytes: 2048 }]} />);
    expect(screen.getByRole("columnheader", { name: "Size" })).toBeInTheDocument();
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
  });
});
