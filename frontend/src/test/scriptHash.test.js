import { afterEach, describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";
import { exactFile, findCapturedFile, isScript, scriptHash } from "../lib/scriptHash";
import { fileVerdict, verdictText } from "../lib/files";

const SCRIPT = "#!/bin/sh\necho ä “x”\r\nexit 0\n";
const HASH = createHash("sha256").update(SCRIPT, "utf8").digest("hex");
const answer = (rows, ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => ({ rows }) }));

afterEach(() => vi.unstubAllGlobals());

describe("scriptHash", () => {
  it("hashes the bytes as they are, last newline and all", async () => {
    expect(await scriptHash(SCRIPT)).toBe(HASH);
    expect(await scriptHash(SCRIPT.trimEnd())).not.toBe(HASH);
  });
  it("is null where the browser will not hash", async () => {
    vi.stubGlobal("crypto", {});
    expect(await scriptHash(SCRIPT)).toBeNull();
  });
});

describe("findCapturedFile", () => {
  it("finds the file with that very hash, sending the hash and nothing else", async () => {
    const fetch = answer([{ sha256: HASH.toUpperCase(), vt_found: false }]);
    vi.stubGlobal("fetch", fetch);
    expect(await findCapturedFile("/files", SCRIPT)).toMatchObject({ vt_found: false });
    expect(fetch.mock.calls[0][0]).toBe(`/files?search=${HASH}&limit=1`);
  });
  it("says nothing about a file that only looks alike", async () => {
    vi.stubGlobal("fetch", answer([{ sha256: "0".repeat(64) }]));
    expect(await findCapturedFile("/files", SCRIPT)).toBeNull();
    expect(exactFile(HASH, { rows: [{ sha256: HASH.slice(0, 63) }, {}] })).toBeNull();
    expect(exactFile(HASH, null)).toBeNull();
    expect(exactFile(null, { rows: [{ sha256: null }] })).toBeNull();
  });
  it("does not ask about a single command", async () => {
    const fetch = answer([]);
    vi.stubGlobal("fetch", fetch);
    expect(await findCapturedFile("/files", "ls\n")).toBeNull();
    expect(isScript(null)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("tells a failed request from no match", async () => {
    vi.stubGlobal("fetch", answer([], false));
    await expect(findCapturedFile("/files", SCRIPT)).rejects.toThrow("API error 500");
  });
});

describe("fileVerdict", () => {
  it.each([
    [{ vt_found: false }, "notFound", "VirusTotal had never seen it when it was looked up."],
    [{ vt_found: true, vt_malicious: 43, vt_undetected: 21 }, "malicious", "Flagged as malware by 43 of 64 antivirus engines."],
    [{ vt_found: true, vt_malicious: 0, vt_suspicious: 1, vt_undetected: 9 }, "suspicious", "Called suspicious by 1 of 10 antivirus engines."],
    [{ vt_found: true, vt_malicious: 0, vt_undetected: 60 }, "clean", "Flagged by none of 60 antivirus engines."],
    [{ vt_found: true }, "clean", "VirusTotal knows it, and no engine has flagged it."],
    [{ vt_found: null }, "pending", "Not looked up on VirusTotal yet."],
  ])("%j is %s", (file, verdict, text) => {
    expect(fileVerdict(file)).toBe(verdict);
    expect(verdictText(file)).toBe(text);
  });
});
