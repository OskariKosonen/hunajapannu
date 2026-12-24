import { useEffect, useRef } from "react";

/**
 * What every dialog on the site has to do, in one place: move focus in, keep
 * Tab inside, close on Escape, hold the page still, and give focus back.
 *
 * Dialogs can stack: the command palette opens over an attacker's profile.
 * Only the top one answers the keyboard, so Escape closes one layer at a
 * time, and the page starts scrolling again when the last one is gone.
 */

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

const open = [];
/** Whether a dialog has the keyboard, for shortcuts that belong to the page. */
export const isModalOpen = () => open.length > 0;
let overflowBefore = "";

/**
 * @param {object} panelRef          The dialog element.
 * @param {object} [options]
 * @param {function} [options.onClose]
 * @param {object} [options.initialFocusRef]  What to focus on open.
 */
export function useModal(panelRef, { onClose, initialFocusRef } = {}) {
  // In a ref so an inline onClose does not close and reopen the trap.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const layer = {};
    const previouslyFocused = document.activeElement;
    if (open.length === 0) {
      overflowBefore = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    open.push(layer);
    initialFocusRef?.current?.focus();

    const onKeyDown = (e) => {
      if (open.at(-1) !== layer) return;
      if (e.key === "Escape") {
        onCloseRef.current?.();
        return;
      }
      if (e.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll(FOCUSABLE);
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const outside = !panelRef.current.contains(document.activeElement);
      if (e.shiftKey && (outside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      open.splice(open.indexOf(layer), 1);
      if (open.length === 0) document.body.style.overflow = overflowBefore;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
    // Once per opening: the refs are stable for the life of the dialog.
  }, [panelRef, initialFocusRef]);
}
