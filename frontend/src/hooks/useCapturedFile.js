import { useEffect, useState } from "react";
import { API } from "../lib/api";
import { findCapturedFile } from "../lib/scriptHash";

// Whatever was found, so opening the same visit again does not ask again.
const answers = new Map();

/**
 * The captured file a script is, to the last byte, or null. A failure is null
 * as well: there is nothing to say then either.
 *
 * @param {string} text  The script, whole.
 */
export function useCapturedFile(text) {
  const [file, setFile] = useState(() => answers.get(text) ?? null);
  useEffect(() => {
    if (answers.has(text)) return undefined;
    const controller = new AbortController();
    findCapturedFile(API.FILES, text, { signal: controller.signal })
      .then((row) => {
        answers.set(text, row);
        if (!controller.signal.aborted) setFile(row);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [text]);
  return file;
}
