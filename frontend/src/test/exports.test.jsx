import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ApiReference from "../components/ApiReference";
import IocExport from "../components/IocExport";

describe("IocExport", () => {
  const endpoint = "/api/public/cowrie/iocs";
  afterEach(() => vi.restoreAllMocks());

  const withClipboard = () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    return writeText;
  };

  it("offers both raw and defanged copies, plus file downloads", () => {
    render(<IocExport endpoint={endpoint} />);
    expect(screen.getByRole("button", { name: "Copy IP addresses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy defanged IP addresses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy commands/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy defanged commands/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy file hashes" })).toBeInTheDocument();
    // Downloads are real links so right-click / save-as behaves normally.
    // Every kind in every format: addresses, commands, download links, hashes.
    for (const name of [/^CSV/, /^Text/, /^JSON/]) expect(screen.getAllByRole("link", { name })).toHaveLength(4);
  });

  it("asks the API for commands, and for the defanged variant of them", async () => {
    const writeText = withClipboard();
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, text: () => Promise.resolve("# header\nwget hxxp://1.2.3[.]4/b.sh\n") })
    );
    render(<IocExport endpoint={endpoint} />);
    fireEvent.click(screen.getByRole("button", { name: /copy defanged commands/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const requested = String(global.fetch.mock.calls[0][0]);
    expect(requested).toContain("type=commands");
    expect(requested).toContain("defang=1");
    expect(requested).toContain("format=txt");
  });

  it("asks the API for the defanged variant rather than mangling text locally", async () => {
    const writeText = withClipboard();
    global.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, text: () => Promise.resolve("# header\n1.2.3[.]4\n") })
    );
    render(<IocExport endpoint={endpoint} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy defanged IP addresses" }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const url = String(global.fetch.mock.calls[0][0]);
    expect(url).toContain("defang=1");
    expect(url).toContain("format=txt");
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("1.2.3[.]4"));
  });

  it("strips the comment header when copying, since a block list wants indicators", async () => {
    const writeText = withClipboard();
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve("# hunajapannu.fi\n# window: 24h\n#\n1.2.3.4\n5.6.7.8\n"),
      })
    );
    render(<IocExport endpoint={endpoint} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy IP addresses" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("1.2.3.4\n5.6.7.8"));
  });

  it("changes the window without losing the format", () => {
    render(<IocExport endpoint={endpoint} />);
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    const csv = screen.getAllByRole("link", { name: /csv/i })[0];
    expect(csv.getAttribute("href")).toContain("hours=168");
    expect(csv.getAttribute("href")).toContain("format=csv");
  });

  it("says so when the clipboard is unavailable instead of failing silently", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    global.fetch = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve("1.2.3.4") }));
    render(<IocExport endpoint={endpoint} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy IP addresses" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/download links still work/i);
  });
});

describe("ApiReference", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lists every endpoint as a link that works, and copies it as curl", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ApiReference />);
    fireEvent.click(screen.getByRole("button", { name: /^Show the other/ }));
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toHaveLength(23);
    expect(links.every((h) => h.startsWith("/api/public/cowrie/"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Copy curl command for /status" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("curl 'https://hunajapannu.fi/api/public/cowrie/status'"));
  });
});

