import { useLayoutEffect, useRef, useState } from "react";

/**
 * An element's width in CSS pixels, kept current. The charts draw at measured
 * size, so one SVG unit is one pixel and nothing distorts at any width.
 *
 * Falls back to a sensible width until measured (and under jsdom, which has
 * no layout at all), so chart geometry never divides by zero.
 */
export function useMeasuredWidth(fallback = 600) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setWidth(w);
    };
    measure();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return [ref, width];
}
