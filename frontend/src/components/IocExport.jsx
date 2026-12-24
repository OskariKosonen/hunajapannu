import { memo, useCallback, useState } from "react";
import SegmentedControl from "./ui/SegmentedControl";

/**
 * Take the indicators away.
 *
 * Plain text for a block list, CSV for a spreadsheet, JSON for a program, and
 * defanged for anywhere a live address would be clicked, linkified or eaten by
 * a link scanner.
 *
 * @param {string} endpoint  API.IOCS
 */

const WINDOWS = [
  { value: "24", label: "24 hours" },
  { value: "168", label: "7 days" },
];
const PERIOD = { 24: "the past 24 hours", 168: "the past 7 days" };

// Commands are for searching logs, not for blocking, but they are what people
// most often want to take away. Defanging rewrites any address inside one, so
// a wget line survives being pasted into a ticket. A hash has nothing to defang.
const ROWS = [
  { type: "ips", title: "IP addresses", detail: (period) => `Every address seen in ${period}.`, defang: true },
  { type: "commands", title: "Commands", detail: (period) => `Different commands typed in ${period}.`, defang: true },
  // The API does not window these: a server that handed out malware stays one.
  { type: "urls", title: "Download links", detail: () => "Where commands fetched files from, since the start.", defang: true },
  { type: "hashes", title: "File hashes", detail: (period) => `SHA-256 of files first caught in ${period}.` },
];
const FORMATS = [
  ["csv", "CSV"],
  ["txt", "Text"],
  ["json", "JSON"],
];

const ACTION = "link inline-flex min-h-11 items-center nav:min-h-8";

const IocExport = ({ endpoint }) => {
  const [hours, setHours] = useState("24");
  const [copied, setCopied] = useState("");

  const url = useCallback((params) => `${endpoint}?${new URLSearchParams({ hours, ...params })}`, [endpoint, hours]);

  const copy = useCallback(
    async (id, params) => {
      try {
        const res = await fetch(url({ format: "txt", ...params }));
        if (!res.ok) throw new Error(`API error ${res.status}`);
        const text = await res.text();
        // Strip the provenance header when copying to the clipboard: pasting
        // into a block list wants indicators, not comments. The downloads
        // keep it, because a file outlives the context it came from.
        const body = text.split("\n").filter((l) => l && !l.startsWith("#")).join("\n");
        await navigator.clipboard.writeText(body);
        setCopied(id);
      } catch {
        setCopied("failed");
      }
      setTimeout(() => setCopied(""), 2000);
    },
    [url]
  );

  const copyButton = (id, label, params, name) => (
    <button type="button" onClick={() => copy(id, params)} aria-label={`${label} ${name}`} className={ACTION}>
      {/* Both words are laid out, so the change moves nothing. */}
      <span className="grid justify-items-start">
        <span className={`[grid-area:1/1] ${copied === id ? "invisible" : ""}`}>{label}</span>
        <span aria-hidden="true" className={`[grid-area:1/1] ${copied === id ? "text-honey" : "invisible"}`}>
          Copied
        </span>
      </span>
    </button>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 text-sm">
        <span className="text-fg-subtle">Seen in the past</span>
        <SegmentedControl label="Time window" options={WINDOWS} value={hours} onChange={setHours} />
      </div>
      <ul className="mt-3 border-t border-line-strong">
        {ROWS.map(({ type, title, detail, defang }) => {
          // "IP addresses" keeps its capitals in the middle of a sentence.
          const name = title.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase());
          return (
            <li
              key={type}
              className="grid gap-x-8 border-b border-line py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center nav:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_26rem]"
            >
              <h3 className="text-base font-medium">{title}</h3>
              <p className="text-sm text-fg-muted md:col-start-1 nav:col-start-auto">{detail(PERIOD[hours])}</p>
              <p className="flex flex-wrap gap-x-4 text-sm sm:gap-x-6 md:col-start-2 md:row-span-2 md:row-start-1 nav:col-start-auto nav:row-span-1 nav:row-start-auto">
                {copyButton(type, "Copy", { type }, name)}
                {defang && copyButton(`${type}-defanged`, "Copy defanged", { type, defang: "1" }, name)}
                {FORMATS.map(([format, label], i) => (
                  <a
                    key={format}
                    href={url({ type, format })}
                    download={`hunajapannu-${type}.${format}`}
                    aria-label={`${label}, ${name}`}
                    className={`${ACTION} ${i === 0 ? "nav:ml-auto" : ""}`}
                  >
                    {label}
                  </a>
                ))}
              </p>
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">
        {copied && copied !== "failed" ? "Copied" : ""}
      </p>
      {copied === "failed" && (
        <p role="alert" className="mt-3 text-base text-danger">
          Could not copy. The download links still work.
        </p>
      )}
    </div>
  );
};

export default memo(IocExport);
