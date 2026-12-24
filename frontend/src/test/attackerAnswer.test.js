import { describe, it, expect } from "vitest";
import { attackerAnswer } from "../lib/attackerAnswer";
import { countryInProse } from "../lib/format";
import { listOf, say, textOf } from "../lib/parts";

const T0 = "2026-12-01T10:00:00.000Z";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const profile = (over = {}, span = 0) => {
  const to = new Date(Date.parse(T0) + span).toISOString();
  return {
    ip: "203.0.113.9", country_iso: "BR", events: 1, first_seen: T0, last_seen: to, active_days: Math.ceil(span / DAY) || 1,
    sessions: 1, sessions_with_commands: 0, logins: 0, passwords: 0, usernames: 0, credential_pairs: 0, commands: 0,
    window: { capped: false, limit: 20000, from: T0, to }, top_credentials: [],
    client: { shared_with: null }, tunnels: { requests: 0 }, peer: null, payload_host: null, ...over,
  };
};
const never = (over) => profile({ events: 0, sessions: 0, first_seen: null, last_seen: null, active_days: 0, window: { capped: false, from: null, to: null }, ...over });
const textFor = (p, options) => attackerAnswer(p, options).text;
const root = [{ username: "root", password: "v6FHc", total: 3 }];

describe("attackerAnswer", () => {
  it("knows a scanner that came once from one that keeps coming", () => {
    expect(attackerAnswer(profile())).toMatchObject({ kind: "scanner", text: "An address in Brazil that connected once and never tried to log in." });
    expect(textFor(profile({ events: 40, sessions: 40 }, 3 * DAY))).toBe("An address in Brazil that connected 40 times over 3 days and never tried to log in.");
  });

  it("sums up a password guesser", () => {
    expect(attackerAnswer(profile({ events: 1236, sessions: 412, logins: 412, passwords: 412, credential_pairs: 412 }, 3 * DAY))).toMatchObject({
      kind: "guesser", text: "An address in Brazil that tried 412 passwords over 3 days and never ran a command.",
    });
    expect(textFor(profile({ events: 9, sessions: 40, logins: 40, passwords: 1, credential_pairs: 1, top_credentials: [{ username: "0", password: "0" }] }, 2 * HOUR))).toBe(
      "An address in Brazil that tried 0 / 0 40 times in 2 hours and never ran a command."
    );
  });

  it("names the one login a visitor uses, and links it", () => {
    const a = attackerAnswer(profile({ country_iso: "CZ", events: 13, sessions: 3, sessions_with_commands: 3, logins: 3, passwords: 1, credential_pairs: 1, commands: 7, top_credentials: root }, 2.3 * DAY));
    expect(a.text).toBe("An address in Czechia that has only ever used root / v6FHc. It came 3 times over 2 days and ran commands every time.");
    expect(a.parts.filter((p) => p.pick)).toEqual([
      { text: "Czechia", pick: "cc:CZ" },
      { text: "root / v6FHc", pick: "cred:root/v6FHc" },
    ]);
    expect(textFor(profile({ events: 4, sessions_with_commands: 1, logins: 1, passwords: 1, credential_pairs: 1, commands: 1, top_credentials: root }))).toBe(
      "An address in Brazil that got in with root / v6FHc on its first try and ran 1 command."
    );
  });

  it("does not print a password that would break the heading", () => {
    for (const password of ["x".repeat(200), "a\nb", "", "‮abc"])
      expect(textFor(profile({ events: 4, sessions_with_commands: 1, logins: 1, passwords: 1, credential_pairs: 1, commands: 2, top_credentials: [{ username: "root", password }] }))).toBe(
        "An address in Brazil that got in on its first try and ran 2 commands."
      );
  });

  it("counts a repeat visitor's visits, with the time underneath", () => {
    const a = attackerAnswer(profile({ country_iso: "US", events: 334, sessions: 65, sessions_with_commands: 6, logins: 65, passwords: 15, credential_pairs: 15, commands: 6, active_days: 7,
      peer: { list_count: 54, lists: 191 } }, 301 * DAY));
    expect(a.kind).toBe("visitor");
    expect(a.text).toBe("An address in the United States that tried 15 passwords in 65 visits and ran commands in 6 of them.");
    expect(a.more[0]).toBe("All of this happened on 7 days spread over 10 months.");
    expect(a.more[1]).toMatch(/54 peer lists that a botnet worm/);
  });

  it("covers commands with no login on record", () => {
    expect(textFor(profile({ events: 5, commands: 4, sessions_with_commands: 1 }, 4 * 60_000))).toBe("An address in Brazil that ran 4 commands in 4 minutes.");
    expect(textFor(profile({ events: 9, commands: 4, sessions: 3, sessions_with_commands: 2 }, HOUR))).toBe(
      "An address in Brazil that came 3 times in 1 hour and ran commands on 2 of those visits."
    );
  });

  it("never says never about a window", () => {
    const a = attackerAnswer(profile({ country_iso: "CH", events: 20000, sessions: 9872, logins: 9839, passwords: 2, credential_pairs: 2, first_seen: "2026-07-21T07:30:59.911Z",
      window: { capped: true, limit: 20000, from: T0, to: T0 }, tunnels: { requests: 29110 } }, DAY));
    expect(a).toMatchObject({
      kind: "guesser",
      text: "An address in Switzerland that has been coming since 21 Jul 2026. In its newest 20,000 events it made 9,839 login attempts with 2 passwords and ran no command.",
      more: ["It also tried 29,110 times to relay traffic through the server."],
    });
    expect(a.text).not.toMatch(/never/);
  });

  it("explains an address that is only mentioned", () => {
    expect(attackerAnswer(never({ peer: { list_count: 43, lists: 191 } }))).toMatchObject({
      kind: "mentioned", text: "An address in Brazil that has never connected here. It is on 43 of the 191 peer lists that a botnet worm brought here.",
    });
    expect(attackerAnswer(never({ country_iso: null, payload_host: { urls: 1 }, peer: { list_count: 1, lists: 191 } }))).toMatchObject({
      kind: "mentioned",
      text: "A server that attackers download from. It has never connected here itself, but commands captured here point to 1 URL on it.",
      more: ["It is on 1 of the 191 peer lists that a botnet worm brought here."],
    });
  });

  it("answers for an address nobody has seen, and for one nobody can", () => {
    expect(attackerAnswer(null, { ip: "8.8.8.8", notFound: true }).kind).toBe("unknown");
    expect(attackerAnswer(never()).kind).toBe("unknown");
    expect(attackerAnswer(null, { ip: "192.168.1.1", notFound: true }).kind).toBe("private");
  });

  it("waits while nothing is known yet", () => {
    expect(attackerAnswer(null, { ip: "8.8.8.8" })).toBeNull();
    expect(attackerAnswer(undefined)).toBeNull();
  });

  it("survives a profile with fields missing", () => {
    for (const p of [{ events: 5, logins: 5, passwords: 5 }, { events: 1 }, { events: 2, commands: 2 }, { events: 20000, window: { capped: true } }, { events: 3, logins: 1, credential_pairs: 1, passwords: 1 }])
      expect(attackerAnswer(p).text).not.toMatch(/NaN|undefined|null|—/);
  });
});

describe("parts", () => {
  it("joins plain text and keeps links apart", () => {
    const link = { text: "b", pick: "cc:NL" };
    expect(say`a ${link}${null} c${1}${[{ text: "d" }, link]}`).toEqual([{ text: "a " }, link, { text: " c1d" }, link]);
    expect(textOf(say`a ${link}.`)).toBe("a b.");
    expect(listOf(["a"])).toBe("a");
    expect(listOf(["a", "b", "c"])).toBe("a, b and c");
  });
  it("writes countries the way a sentence would", () => {
    expect(["HK", "NL", "cd", "FI", null].map(countryInProse)).toEqual(["Hong Kong", "the Netherlands", "the Democratic Republic of the Congo", "Finland", "Unknown"]);
  });
});
