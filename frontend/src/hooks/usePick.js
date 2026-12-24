import { createContext, useCallback, useContext, useEffect } from "react";

/**
 * The one thing the reader is following, and what the page can say about it.
 *
 *   const { pick, isPicked, toggle, clear } = usePick();
 *   isPicked("cc:NL")          // honey, or not
 *   usePickFact("servers", pick?.kind === "cc" ? "7 of 86 download servers are there." : "");
 *   usePickFact("networks", "", { label: org }); // a better name than AS14061
 *
 * A page states facts only from what it has loaded. The bar at the bottom
 * strings them together; with none, it still names the pick and says where
 * else to look for it.
 */
export const PickContext = createContext({ pick: null, facts: {}, setFact: () => {}, toggle: () => {}, clear: () => {} });

export function usePick() {
  const { pick, facts, toggle, clear } = useContext(PickContext);
  const id = pick?.id;
  const isPicked = useCallback((candidate) => Boolean(id) && candidate === id, [id]);
  return { pick, facts, isPicked, toggle, clear };
}

/**
 * Contributes a sentence to the follow bar while the component is mounted.
 * @param {string} id     Unique on the page.
 * @param {string} text   The sentence, or "" for nothing to say.
 * @param {{ label?: string }} [options]  A name for the pick only this data knows.
 */
export function usePickFact(id, text, { label } = {}) {
  const { setFact } = useContext(PickContext);
  useEffect(() => {
    setFact(id, text || label ? { text, label } : null);
    return () => setFact(id, null);
  }, [id, text, label, setFact]);
}
