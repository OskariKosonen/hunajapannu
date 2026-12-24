import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import {
  LOG_LINES, LOG_LINE_PREFIXES, commandCount, commandCountText, distinctEvents, eventKind, workedLogin,
} from "../lib/visits";

const at = (s, over = {}) => ({ timestamp: `2026-12-20T09:19:${String(s).padStart(2, "0")}.000Z`, username: null, password: null, command: null, ...over });
const FEATURED = [at(1), at(2, { username: "root", password: "x" }), ...["ls", "free -h", "curl a", "#!/bin/sh\nid\nls", "exit"].map((command, i) => at(3 + i, { command }))];

describe("commandCount", () => {
  it("counts what was sent, not the steps inside it", () => {
    expect(commandCount({ session: { events: 7, truncated: false }, events: FEATURED })).toEqual({ count: 5, atLeast: false });
    expect(commandCount(FEATURED).count).toBe(5);
    expect(commandCountText(FEATURED)).toBe("5 commands");
  });
  it("counts an event once however often it was ingested, and a re-run twice", () => {
    expect(commandCount([...FEATURED, ...FEATURED]).count).toBe(5);
    expect(commandCount([at(1, { command: "ls" }), at(2, { command: "ls" })]).count).toBe(2);
  });
  it("leaves out the honeypot's own log lines", () => {
    expect(commandCount([at(1, { command: "Remote SSH version: SSH-2.0-Go" }), at(2, { command: "ls" })]).count).toBe(1);
  });
  it("reads a profile's row, and says when a visit was cut", () => {
    expect(commandCount({ session_id: "a", logins: 1, commands: 3 })).toEqual({ count: 3, atLeast: false });
    expect(commandCountText({ session: { truncated: true }, events: [at(1, { command: "ls" })] })).toBe("at least 1 command");
    expect(commandCountText(null)).toBe("0 commands");
  });
});

describe("eventKind", () => {
  it("tells the kinds apart", () => {
    expect(FEATURED.map(eventKind).slice(0, 3)).toEqual(["connection", "login", "command"]);
    expect(eventKind(at(1, { password: "only" }))).toBe("login");
    expect(eventKind(at(1, { command: "Downloaded URL (http://x) with SHA-256 0" }))).toBe("note");
  });
  it("agrees with the backend about what is not a command", () => {
    const api = createRequire(import.meta.url)("../../../backend/lib/record-class.js");
    expect(new Set(LOG_LINE_PREFIXES)).toEqual(new Set([...api.LOG_ARTIFACT_PREFIXES, ...api.PROMPT_ECHO_PREFIXES]));
    expect(new Set(LOG_LINES)).toEqual(new Set(api.LOG_ARTIFACT_EXACT.filter(Boolean)));
  });
});

it("distinctEvents keeps the same instant of two visits apart", () => {
  expect(distinctEvents([at(1, { session_id: "a" }), at(1, { session_id: "b" }), at(1, { session_id: "a" })])).toHaveLength(2);
  expect(distinctEvents(undefined)).toEqual([]);
});

describe("workedLogin", () => {
  it("is the last login before the first command", () => {
    const events = [at(1, { username: "admin" }), at(2, { username: "root" }), at(3, { command: "id" }), at(4, { username: "late" })];
    expect(workedLogin(events).username).toBe("root");
  });
  it("is unknown without a command, or without a login", () => {
    expect(workedLogin([at(1, { username: "root" })])).toBeNull();
    expect(workedLogin([at(1), at(2, { command: "id" })])).toBeNull();
    expect(workedLogin([])).toBeNull();
  });
});
