import { describe, it, expect } from "vitest";
import { parsePick, pickKey } from "../lib/pickKey";

describe("pickKey", () => {
  it.each([
    ["cc", "NL", "cc:NL"],
    ["asn", 14061, "asn:14061"],
    ["host", "203.0.113.5", "host:203.0.113.5"],
    ["name", "loader.sh", "name:loader.sh"],
    ["cred", { username: "root", password: "a/b:c%" }, "cred:root/a/b:c%"],
    ["cred", { username: "a/b%2F", password: "" }, "cred:a%2Fb%252F/"],
  ])("%s survives the round trip", (kind, value, key) => {
    expect(pickKey(kind, value)).toBe(key);
    expect(parsePick(key)).toEqual({ kind, value });
  });

  it("is null when there is nothing to follow", () => {
    for (const [k, v] of [["cc", null], ["asn", ""], ["host", undefined], ["ip", "1.2.3.4"], ["constructor", "x"]])
      expect(pickKey(k, v)).toBeNull();
  });

  it.each([null, undefined, "", "cc", "cc:", "cc:NLD", "asn:x", "cred:root", "toString:1", ":x"])("refuses %j", (key) => {
    expect(parsePick(key)).toBeNull();
  });
});
