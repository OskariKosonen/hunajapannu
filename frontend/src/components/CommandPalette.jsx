import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { useModal } from "../hooks/useModal";
import { useCatalogue } from "../hooks/useCatalogue";
import { searchSite } from "../lib/siteSearch";
import { cx } from "../lib/cx";
import { SearchIcon, XIcon } from "./ui/icons";

/**
 * Search over the whole site, from the header, Ctrl+K or "/".
 *
 * A dialog holding a combobox: focus stays in the field the whole time and
 * the highlighted result is announced through aria-activedescendant, so
 * typing, arrows and Enter all work without leaving it.
 */

// Shown as typed, because they are looked for as typed.
const VERBATIM = new Set(["address", "file", "commands", "credentials"]);

const CommandPalette = ({ views, onGo, onClose }) => {
  const { techniques } = useCatalogue();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const baseId = useId();
  useModal(panelRef, { onClose, initialFocusRef: inputRef });

  const groups = useMemo(() => searchSite(query, { views, techniques }), [query, views, techniques]);
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  // The list can shrink under the highlight.
  const current = Math.min(active, items.length - 1);
  const optionId = (item) => `${baseId}-${item.id}`;

  // Arrowing past the edge of a long list brings the option into view.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [current, items]);

  const choose = (item) => {
    onClose();
    // Out of the site in a tab of its own, like every link that leaves it.
    if (item.href) window.open(item.href, "_blank", "noopener,noreferrer");
    else onGo(item.params, item.anchor);
  };

  const onKeyDown = (e) => {
    // Enter that confirms an input method's suggestion is not a choice.
    if (e.nativeEvent.isComposing) return;
    let next = null;
    if (e.key === "ArrowDown") next = (current + 1) % items.length;
    else if (e.key === "ArrowUp") next = (current - 1 + items.length) % items.length;
    else if (e.key === "PageDown") next = items.length - 1;
    else if (e.key === "PageUp") next = 0;
    else if (e.key === "Enter") {
      e.preventDefault();
      if (items[current]) choose(items[current]);
      return;
    }
    if (next == null || !items.length) return;
    e.preventDefault();
    setActive(next);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-canvas/80 sm:px-4 sm:pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Search the site"
        onClick={(e) => e.stopPropagation()}
        // Full screen on a phone, where the keyboard takes half of it anyway.
        // dvh so the list ends above the browser's own bars.
        className="flex h-dvh w-full flex-col bg-surface-2 sm:h-auto sm:max-h-[70vh] sm:max-w-2xl sm:rounded-md sm:border sm:border-line-strong"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <SearchIcon size={16} className="text-fg-subtle" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${baseId}-list`}
            aria-autocomplete="list"
            aria-activedescendant={items[current] ? optionId(items[current]) : undefined}
            aria-label="Search the site"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Page, address, command, password, file"
            maxLength={200}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            enterKeyHint="go"
            // 16px: iOS zooms the page into any field with smaller text.
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-fg placeholder:text-fg-subtle focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="-mr-2.5 flex h-11 w-11 items-center justify-center text-fg-muted hover:text-fg"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div
          ref={listRef}
          id={`${baseId}-list`}
          role="listbox"
          aria-label="Results"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar p-2"
        >
          {groups.map((g) => (
            <div key={g.id} role="group" aria-labelledby={`${baseId}-g-${g.id}`} className="pb-1">
              <div id={`${baseId}-g-${g.id}`} className="px-3 pb-1 pt-3 text-sm text-fg-subtle">
                {g.title}
              </div>
              {g.items.map((item) => {
                const selected = item === items[current];
                return (
                  <div
                    key={item.id}
                    id={optionId(item)}
                    role="option"
                    aria-selected={selected}
                    onClick={() => choose(item)}
                    // Move, not enter: the list scrolling under a resting
                    // pointer must not steal the highlight from the arrows.
                    onMouseMove={() => !selected && setActive(items.indexOf(item))}
                    className={cx(
                      "flex min-h-11 cursor-pointer items-center gap-4 px-3 py-1.5 text-base",
                      // Honey on the edge, as on everything the reader has under their hand.
                      selected ? "bg-surface-3 text-fg shadow-[inset_3px_0_0_rgb(var(--honey))]" : "text-fg-muted"
                    )}
                  >
                    <span
                      className={cx(
                        "min-w-0 flex-1 truncate",
                        VERBATIM.has(item.kind) && "mono"
                      )}
                    >
                      {item.label}
                    </span>
                    {item.detail && (
                      <span className="max-w-[55%] shrink-0 truncate text-sm text-fg-subtle">
                        {item.detail}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div role="status" className="sr-only">
          {query.trim() ? `${items.length} ${items.length === 1 ? "result" : "results"}` : ""}
        </div>
      </div>
    </div>
  );
};

export default memo(CommandPalette);
