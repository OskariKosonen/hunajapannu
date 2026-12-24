import { useState } from "react";
import { readEntryState, writeEntryState } from "../lib/nav";

/**
 * Which rows of a table the reader has unfolded or folded, by row id. Kept
 * with the entry in the history, so that Back finds the page as tall as it was
 * left. A row nobody has touched is as `byDefault` says.
 *
 * const rows = useOpenRows("servers-open");
 * rows.isOpen(host, false); rows.toggle(host, wasOpen);
 *
 * @param {string} name  Unique on the page.
 */
export function useOpenRows(name) {
  const [touched, setTouched] = useState(() => readEntryState(name) ?? {});
  return {
    isOpen: (id, byDefault = false) => touched[id] ?? byDefault,
    toggle: (id, wasOpen) => {
      const next = { ...touched, [id]: !wasOpen };
      setTouched(next);
      writeEntryState(name, next);
    },
  };
}
