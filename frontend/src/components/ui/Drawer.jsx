import { useRef } from "react";
import { useModal } from "../../hooks/useModal";
import { XIcon } from "./icons";

/**
 * The panel that slides over a view without leaving it: a session's
 * timeline, an attacker's profile. Full width on a phone.
 *
 * @param {string} label            Accessible name, also the small line above the title.
 * @param {string} closeLabel       Accessible name of the close button.
 * @param {React.ReactNode} header  Under the label, beside the close button.
 * @param {React.ReactNode} [facts] Between the header and the scrolling body.
 */
const Drawer = ({ label, closeLabel, header, facts, onClose, children }) => {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  useModal(panelRef, { onClose, initialFocusRef: closeRef });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose} role="presentation">
      <aside
        ref={panelRef}
        className="flex h-full w-full flex-col border-l border-line-strong bg-surface shadow-2xl sm:max-w-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-fg-subtle">{label}</div>
            {header}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="rounded-md p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors shrink-0"
          >
            <XIcon size={18} />
          </button>
        </header>
        {facts}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-5">{children}</div>
      </aside>
    </div>
  );
};

export default Drawer;
