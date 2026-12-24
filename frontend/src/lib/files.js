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
