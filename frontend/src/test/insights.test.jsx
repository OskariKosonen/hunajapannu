import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { axisTicks } from "../lib/axis";
import PasswordKinds from "../components/figures/PasswordKinds";
import LengthBars from "../components/figures/LengthBars";
import CredentialsTable from "../components/CredentialsTable";
import RelayAttempts from "../components/RelayAttempts";
import { medianLength, passwordKind } from "../lib/passwords";
import ConcentrationPanel from "../components/ConcentrationPanel";
import ClientsPanel from "../components/ClientsPanel";
import TopMalwarePanel from "../components/TopMalwarePanel";
import { clientFamily, groupClients } from "../lib/sshClients";
import { formatDate } from "../lib/format";

const noop = () => {};
afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("chart axis", () => {
  it("does not leave half the plot empty above the peak", () => {
    // 1/2/5 steps alone put a peak of 2,258 on an axis to 5,000.
    expect(axisTicks(2258).at(-1)).toBeLessThanOrEqual(2500);
    expect(axisTicks(2258).length).toBeLessThanOrEqual(6);
  });

  it("keeps ticks whole for tiny counts", () => {
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });
});

describe("formatDate", () => {
  const now = new Date("2026-11-04T12:00:00Z");
  it("drops the year inside the current one", () => {
    expect(formatDate("2026-11-03T12:00:00Z", now)).toBe("3 Nov");
  });
  it("keeps it for earlier years", () => {
    expect(formatDate("2025-11-24T12:00:00Z", now)).toBe("24 Nov 2025");
  });
});

describe("SSH client families", () => {
  it("names the software behind a banner", () => {
    expect(clientFamily("SSH-2.0-Go").id).toBe("go");
    expect(clientFamily("SSH-2.0-libssh2_1.9.0").id).toBe("libssh2");
    expect(clientFamily("SSH-2.0-libssh_0.9.6").id).toBe("libssh");
    expect(clientFamily("SSH-2.0-OpenSSH_8.9p1 Ubuntu-3").id).toBe("openssh");
    expect(clientFamily("SSH-2.0-paramiko_3.4.0").id).toBe("paramiko");
    expect(clientFamily("SSH-2.0-PuTTY_Release_0.78").id).toBe("putty");
    expect(clientFamily("SSH-2.0-whatever").id).toBe("other");
    expect(clientFamily(null).id).toBe("other");
  });

  it("groups banners and puts what the top list left out under Other", () => {
    const families = groupClients(
      [
        { client_version: "SSH-2.0-Go", sessions: 50 },
        { client_version: "SSH-2.0-libssh2_1.9.0", sessions: 20 },
        { client_version: "SSH-2.0-libssh2_1.11.0", sessions: 10 },
      ],
      100
    );
    expect(families.map((f) => [f.id, f.sessions])).toEqual([
      ["go", 50],
      ["libssh2", 30],
      ["other", 20],
    ]);
  });
});

describe("what passwords are made of", () => {
  const data = {
    attempts: 100,
    kinds: { same: 30, digits: 25, letters: 20, mixed: 20, empty: 5 },
    lengths: [
      { length: 0, attempts: 5 },
      { length: 5, attempts: 40 },
      { length: 8, attempts: 45 },
      { length: 14, attempts: 10 },
    ],
  };

  it("shows every kind there is, with its share, as a way to light the pairs", () => {
    const { rerender } = render(<PasswordKinds anatomy={data} active="same" />);
    const same = screen.getByRole("link", { name: /^The username again/ });
    expect(same).toHaveAttribute("aria-current", "true");
    expect(same).toHaveTextContent("30%");
    expect(screen.getByRole("link", { name: /^Digits only/ })).toHaveAttribute("href", "/?kind=digits");
    expect(screen.getByText("No password")).toBeInTheDocument();
    rerender(<PasswordKinds anatomy={{ ...data, kinds: { ...data.kinds, empty: 0 } }} active="same" />);
    expect(screen.queryByText("No password")).toBeNull();
  });

  it("sorts a login the way the API does", () => {
    const kinds = [["a", ""], ["1", "1"], ["a", "123"], ["a", "abc"], ["a", "abc1"], ["a", "ä"]];
    expect(kinds.map(([username, password]) => passwordKind({ username, password }))).toEqual(["empty", "same", "digits", "letters", "mixed", "mixed"]);
  });

  it("finds the length half of all guesses stay under", () => {
    expect(medianLength(data.lengths, 100)).toBe(8);
    expect(medianLength([], 100)).toBeNull();
  });

  it("draws the lengths and names the most common", () => {
    render(<LengthBars lengths={data.lengths} attempts={100} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("Guesses by password length. The most, 45, have 8 characters.");
    expect(screen.getByText("8 characters").closest("p")).toHaveTextContent("45 guesses, 45.0% of all.");
  });
});

describe("ConcentrationPanel", () => {
  it("answers how many networks carry half the traffic", () => {
    render(
      <ConcentrationPanel
        data={{
          events: 100,
          networks: 3214,
          thresholds: [
            { share: 0.5, networks: 6 },
            { share: 0.8, networks: 41 },
            { share: 0.9, networks: 112 },
          ],
          top: [{ asn: 14061, org: "DIGITALOCEAN-ASN", total: 30, cumulative: 0.3 }],
        }}
      />
    );
    expect(screen.getByText("3,214")).toBeInTheDocument();
    expect(screen.getByText("Half")).toBeInTheDocument();
    expect(screen.getByText(/sent half of/)).toBeInTheDocument();
    expect(screen.getByText("DIGITALOCEAN-ASN")).toBeInTheDocument();
  });
});

describe("ClientsPanel", () => {
  it("shows the software and the most widespread fingerprint", () => {
    render(
      <ClientsPanel
        data={{
          days: 30,
          sessions: 100,
          ips: 900,
          fingerprints: 12,
          versioned: 100,
          versions: [{ client_version: "SSH-2.0-Go", sessions: 100, ips: 900 }],
          hassh: [
            { hassh: "06046964c022c6407d15a27b12a6a4fb", sessions: 80, ips: 700, countries: 41, networks: 90, client_version: "SSH-2.0-Go" },
          ],
        }}
      />
    );
    expect(screen.getByText("Go")).toBeInTheDocument();
    expect(screen.getAllByText("700").length).toBeGreaterThan(0);
    expect(screen.getByTitle(/HASSH 06046964/)).toBeInTheDocument();
    expect(screen.getByText(/one tool, many machines/)).toBeInTheDocument();
  });
});

describe("RelayAttempts", () => {
  it("names what each destination port is for", () => {
    render(
      <RelayAttempts
        api={{
          raw: {
            days: 30,
            requests: 9,
            sources: 2,
            destinations: 1,
            ports: [{ dst_port: 25, requests: 9, sources: 2 }, { dst_port: 2535, requests: 1, sources: 1 }],
            hosts: [{ dst_host: "smtp.example.com", dst_port: 25, requests: 9, sources: 2 }],
          },
        }}
      />
    );
    expect(screen.getByText("Sending email")).toHaveTextContent("Sending email port 25");
    expect(screen.getByText("Something else")).toHaveTextContent("port 2535");
    expect(screen.getByText("smtp.example.com")).toBeInTheDocument();
  });
});

describe("long tables", () => {
  const creds = Array.from({ length: 60 }, (_, i) => ({ username: `u${i}`, password: `p${i}`, total: 60 - i, unique_ips: 1 }));
  const answer = (rows, total) => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ rows, total }) }));
  };

  it("show a page, then more on request, instead of a scroll box", async () => {
    answer(creds, 1000);
    render(<CredentialsTable />);
    expect(await screen.findByText("u24 / p24")).toBeInTheDocument();
    expect(screen.queryByText("u25 / p25")).toBeNull();
    expect(screen.getByText(/Showing 25 of 1,000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 25 more" }));
    expect(screen.getByText("u49 / p49")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 10 more" }));
    expect(screen.getByText(/Search to find the rest/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /more/ })).toBeNull();
  });

  it("have nothing under them when everything fits", async () => {
    answer(creds.slice(0, 3), 3);
    render(<CredentialsTable />);
    expect(await screen.findByText("u0 / p0")).toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });
});

describe("Malware verdicts", () => {
  it("summarise the whole set above the table", () => {
    render(
      <TopMalwarePanel
        downloads={[]}
        downloadsTotal={423}
        downloadsError=""
        downloadsLoading={false}
        verdicts={{ malicious: 296, suspicious: 0, clean: 69, notFound: 51, pending: 7 }}
        search=""
        onSearch={noop}
      />
    );
    expect(screen.getByText("296")).toBeInTheDocument();
    expect(screen.getByText(/never seen by virustotal/i)).toBeInTheDocument();
    expect(screen.queryByText(/suspicious/i)).toBeNull();
  });
});
