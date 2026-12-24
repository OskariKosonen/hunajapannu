import { createContext, useContext, useEffect, useRef } from "react";

/**
 * Focus follows a navigation to the new page's heading, so a screen reader
 * announces where it is and Tab carries on from there. It used to drop to the
 * document, which reads as nothing having happened.
 *
 * The shell raises the flag when a page is replaced; the heading takes it when
 * it appears, which for a page that is still downloading is a moment later.
 */
export const PageFocusContext = createContext({ current: false });

export function usePageFocus() {
  const pendingRef = useContext(PageFocusContext);
  const ref = useRef(null);
  useEffect(() => {
    if (!pendingRef.current) return;
    pendingRef.current = false;
    ref.current?.focus({ preventScroll: true });
  }, [pendingRef]);
  return ref;
}
