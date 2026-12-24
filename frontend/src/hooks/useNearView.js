import { useEffect, useRef, useState } from "react";

/**
 * True once an element is about to scroll into view, and from then on. For
 * figures far down a page: their data is fetched when somebody is on the way
 * to them, and there by the time they arrive.
 *
 * const [ref, near] = useNearView();
 * const api = useApi(near ? API.HISTORY : null);
 */
export function useNearView(margin = "900px") {
  const ref = useRef(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: margin }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near, margin]);
  return [ref, near];
}
