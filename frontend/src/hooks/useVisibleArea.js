import { useCallback, useSyncExternalStore } from "react";

/**
 * The part of the window that the on-screen keyboard leaves, as { top, height }
 * in pixels, or null where the browser does not say. A phone's keyboard covers
 * the page without making it any shorter, so a list that fills the screen ends
 * underneath it.
 */
export function useVisibleArea() {
  const subscribe = useCallback((changed) => {
    const area = window.visualViewport;
    if (!area) return () => {};
    area.addEventListener("resize", changed);
    area.addEventListener("scroll", changed);
    return () => {
      area.removeEventListener("resize", changed);
      area.removeEventListener("scroll", changed);
    };
  }, []);
  // As text, because a new object every time would look like a change.
  const read = () => {
    const area = window.visualViewport;
    return area ? `${Math.round(area.offsetTop)} ${Math.round(area.height)}` : "";
  };
  const now = useSyncExternalStore(subscribe, read, () => "");
  if (!now) return null;
  const [top, height] = now.split(" ").map(Number);
  return { top, height };
}
