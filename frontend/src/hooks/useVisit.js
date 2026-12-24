import { useSyncExternalStore } from "react";
import { currentVisit, subscribe } from "../lib/shell/visit";

/** The visitor's visit to the simulated server. See lib/shell/visit.js. */
export const useVisit = () => useSyncExternalStore(subscribe, currentVisit);
