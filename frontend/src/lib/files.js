import { fileKind } from "./fileKind";
import { formatNumber } from "./format";

/**
 * What VirusTotal says about a captured file.
 *
 * A file is looked up once, usually within hours of being caught, and not
 * again. So "never seen" is what VirusTotal said then, and the wording is in
 * the past: it may well know the file today.
 *
 * Exports
 *   fileVerdict(file)  "malicious" | "suspicious" | "clean" | "notFound" | "pending",
 *                      with the precedence /files uses for its `verdicts`
 *   verdictText(file)  a sentence: "Flagged as malware by 43 of 64 antivirus engines."
 *   verdictWords(file) the same for a table: { text: "43 of 64 engines", share: 0.67 },
 *                      with share null when no engine was asked
 *   fileMatches(file, query)  every word typed is in its hash, or in what kind
 *                      of file it is, in our words or in VirusTotal's
 */

export function fileVerdict(file) {
  if (file.vt_found === false) return "notFound";
  if (file.vt_malicious > 0) return "malicious";
  if (file.vt_suspicious > 0) return "suspicious";
  return file.vt_found === true ? "clean" : "pending";
}

const enginesOf = (f) => (f.vt_malicious ?? 0) + (f.vt_suspicious ?? 0) + (f.vt_harmless ?? 0) + (f.vt_undetected ?? 0) + (f.vt_timeout ?? 0);

export function verdictText(file) {
  const engines = enginesOf(file);
  const of = `of ${formatNumber(engines)} antivirus engines`;
  switch (fileVerdict(file)) {
    case "notFound": return "VirusTotal had never seen it when it was looked up.";
    case "malicious": return `Flagged as malware by ${formatNumber(file.vt_malicious)} ${of}.`;
    case "suspicious": return `Called suspicious by ${formatNumber(file.vt_suspicious)} ${of}.`;
    case "clean": return engines > 0 ? `Flagged by none ${of}.` : "VirusTotal knows it, and no engine has flagged it.";
    default: return "Not looked up on VirusTotal yet.";
  }
}

export function verdictWords(file) {
  const engines = enginesOf(file);
  const of = `of ${formatNumber(engines)} engines`;
  const share = (part) => (engines > 0 ? part / engines : null);
  switch (fileVerdict(file)) {
    case "notFound": return { text: "never seen before", share: null };
    case "malicious": return { text: `${formatNumber(file.vt_malicious)} ${of}`, share: share(file.vt_malicious) };
    case "suspicious": return { text: `suspicious to ${formatNumber(file.vt_suspicious)} ${of}`, share: share(file.vt_suspicious) };
    case "clean": return { text: engines > 0 ? `none ${of}` : "no engine", share: engines > 0 ? 0 : null };
    default: return { text: "not checked yet", share: null };
  }
}

export function fileMatches(file, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [file.sha256, fileKind(file), file.vt_type, file.vt_magic].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}
