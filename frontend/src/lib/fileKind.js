/**
 * What a captured file is, in a few words. What VirusTotal made of it is in
 * lib/files.js.
 *
 *   fileKind(row)  "Linux program, 64-bit ARM", from VirusTotal's description
 *   VERDICTS       the verdicts in the order they are drawn, with the words a
 *                  key or a filter uses: "62 never seen by VirusTotal"
 */

export const VERDICTS = [
  { id: "malicious", label: "flagged as malware" },
  { id: "suspicious", label: "called suspicious" },
  { id: "clean", label: "flagged by no engine" },
  { id: "pending", label: "not checked yet" },
  { id: "notFound", label: "never seen by VirusTotal" },
];

// What `file` says about the processor a program is for.
const PROCESSORS = [
  [/x86-64/, "PC"],
  [/80386/, "PC"],
  [/ARM|aarch64/i, "ARM"],
  [/MIPS/, "MIPS"],
  [/PowerPC/, "PowerPC"],
  [/Renesas|SuperH/, "SuperH"],
  [/SPARC/, "SPARC"],
  [/68(?:0\d0|k)|Motorola/, "68k"],
  [/RISC-V/, "RISC-V"],
];
const KINDS = { Text: "Text", HTML: "Web page", "Shell script": "Shell script", Powershell: "PowerShell script", GZIP: "Archive", unknown: "Data" };

export function fileKind(row) {
  const magic = row.vt_magic || "";
  if (/^ELF/.test(magic)) {
    const bits = /^ELF 64/.test(magic) ? "64-bit" : /^ELF 32/.test(magic) ? "32-bit" : "";
    const processor = PROCESSORS.find(([pattern]) => pattern.test(magic))?.[1] ?? "";
    return ["Linux program", [bits, processor].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  }
  return KINDS[row.vt_type] ?? row.vt_type ?? "Unknown";
}
