import { useCallback, useEffect, useMemo, useState } from "react";
import { PickContext } from "../hooks/usePick";
import { replaceAndTell } from "../lib/nav";
import { describePick } from "../lib/picks";

/** Holds what the reader is following. See hooks/usePick.js for how to use it. */
const readPick = () => describePick(new URLSearchParams(window.location.search).get("pick"));

const PickProvider = ({ children }) => {
  const [pick, setPick] = useState(readPick);
  const [facts, setFacts] = useState({});

  useEffect(() => {
    // The same object while the pick is the same, so nothing downstream redraws.
    const onPop = () => setPick((now) => {
      const next = readPick();
      return now?.id === next?.id ? now : next;
    });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // In place, not as a step in the history: trying three countries on the map
  // should not take three Backs to undo.
  const toggle = useCallback((id) => {
    const now = new URLSearchParams(window.location.search).get("pick");
    replaceAndTell({ pick: now === id ? null : id });
  }, []);
  const clear = useCallback(() => replaceAndTell({ pick: null }), []);
  const setFact = useCallback((id, fact) => {
    setFacts((all) => {
      if (all[id]?.text === fact?.text && all[id]?.label === fact?.label) return all;
      const next = { ...all, [id]: fact };
      if (!fact) delete next[id];
      return next;
    });
  }, []);

  const value = useMemo(() => ({ pick, facts, setFact, toggle, clear }), [pick, facts, setFact, toggle, clear]);
  return <PickContext.Provider value={value}>{children}</PickContext.Provider>;
};

export default PickProvider;
