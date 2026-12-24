import { useEffect, useState } from "react";
import { readEntryState, writeEntryState } from "../lib/nav";

/**
 * Reveals a long list a page at a time instead of scrolling it inside a box.
 * Starts over whenever resetKey changes (a new search or filter), but not
 * when the same list refreshes, so a reader's place survives the refresh.
 *
 * `footer` is the ListFooter's props, or null when everything already fits,
 * so a panel draws no empty footer bar.
 *
 * Give it a `name`, unique on the page, and Back finds the list as long as it
 * was left: the count is kept with the entry in the history.
 */
export function useShowMore(rows, { step = 25, resetKey = "", total, searchable = true, name } = {}) {
  const remembered = () => (name && readEntryState(name)) || { key: resetKey, count: step };
  const [state, setState] = useState(remembered);
  const count = state.key === resetKey ? state.count : step;
  // Back to an earlier entry of the same page, which this list survived.
  useEffect(() => {
    if (!name) return undefined;
    const onPop = () => setState((now) => readEntryState(name) || now);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [name]);
  const more = () => {
    const next = { key: resetKey, count: count + step };
    setState(next);
    if (name) writeEntryState(name, next);
  };
  const shown = rows.slice(0, count);
  const all = total ?? rows.length;
  const needed = rows.length > 0 && (shown.length < rows.length || all > rows.length);
  return {
    shown,
    // How many rows there will be, for the space to keep while they load.
    limit: count,
    footer: needed
      ? {
          shown: shown.length,
          loaded: rows.length,
          total: all,
          step,
          searchable,
          onMore: more,
        }
      : null,
  };
}
