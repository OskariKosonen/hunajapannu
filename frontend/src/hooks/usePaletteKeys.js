import { useCallback, useEffect, useState } from "react";

const isTyping = (el) => Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"]'));

/**
 * Whether the command palette is open, and the keys that open it: Ctrl+K or
 * Cmd+K anywhere, and "/" unless the reader is typing one.
 */
export function usePaletteKeys() {
  const [paletteOpen, setOpen] = useState(false);
  const openPalette = useCallback(() => setOpen(true), []);
  const closePalette = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKeyDown = (e) => {
      // e.key, not e.code: "/" is Shift+7 on a Finnish keyboard.
      const slash = e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target);
      const chord = e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
      if (!slash && !chord) return;
      // Both have a meaning of their own in Firefox.
      e.preventDefault();
      setOpen((was) => (chord ? !was : true));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return { paletteOpen, openPalette, closePalette };
}
