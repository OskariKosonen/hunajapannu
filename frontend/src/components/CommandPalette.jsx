import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../hooks/useApi";
import { useModal } from "../hooks/useModal";
import { useVisibleArea } from "../hooks/useVisibleArea";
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
 *
 * On a phone it fills what the keyboard leaves of the screen, and a result's
 * second half goes under the first.
 */

// These search for what was typed, and say so: "Search commands for wget".
const SEARCHES = new Set(["commands", "credentials", "network"]);

const Result = ({ item }) => {
  if (SEARCHES.has(item.kind) || item.detail === "Search files") {
    return (
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {item.detail} for <span className="mono">{item.label}</span>
      </span>
    );
  }
  return (
    <>
      <span className={cx("block min-w-0 [overflow-wrap:anywhere] sm:flex-1", ["address", "file"].includes(item.kind) && "mono")}>
        {item.label}
      </span>
      {item.detail && <span className="block text-sm text-fg-subtle sm:max-w-[60%] sm:text-right">{item.detail}</span>}
    </>
  );
};

const CommandPalette = ({ views, onGo, onClose }) => {
  const { techniques } = useCatalogue();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const baseId = useId();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const visible = useVisibleArea();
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
      className="fixed inset-0 z-[70] flex items-start justify-center bg-canvas/85 sm:px-4 sm:pt-[10vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Search the site"
        onClick={(e) => e.stopPropagation()}
        style={isPhone && visible ? { height: visible.height, marginTop: visible.top } : undefined}
        className="flex h-dvh w-full flex-col bg-canvas sm:h-auto sm:max-h-[74vh] sm:max-w-2xl sm:border sm:border-line-strong"
      >
        <div className="flex shrink-0 items-center gap-3 border-b-[1.5px] border-honey px-4 sm:px-6">
          <SearchIcon size={18} className="text-fg-subtle" />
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
              // The best result is at the top, which is not where the list was.
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            onKeyDown={onKeyDown}
            placeholder={isPhone ? "Page, address, password" : "Page, address, command, password, network, file"}
            maxLength={200}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            enterKeyHint="go"
            // 16px at least: iOS zooms the page into any field with smaller text.
            className="h-[60px] min-w-0 flex-1 bg-transparent text-lg text-fg placeholder:text-fg-subtle focus:outline-none sm:text-xl"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-fg-muted hover:text-fg"
          >
            <XIcon size={18} />
          </button>
        </div>

        <div
          ref={listRef}
          id={`${baseId}-list`}
          role="listbox"
          aria-label="Results"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar pb-3"
        >
          {groups.map((g) => (
            <div
              key={g.id}
              role="group"
              aria-labelledby={`${baseId}-g-${g.id}`}
              className="border-t border-line pb-2 pt-4 first:border-t-0"
            >
              <div id={`${baseId}-g-${g.id}`} className="px-4 pb-1 text-sm text-honey sm:px-6">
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
                      "min-h-11 cursor-pointer scroll-my-12 px-4 py-2 text-base sm:flex sm:items-baseline sm:gap-6 sm:px-6",
                      // Honey on the edge, as on everything the reader has under their hand.
                      selected ? "bg-surface-2 text-fg shadow-[inset_3px_0_0_rgb(var(--honey))]" : "text-fg"
                    )}
                  >
                    <Result item={item} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p aria-hidden="true" className="hidden shrink-0 border-t border-line px-6 py-2.5 text-sm text-fg-subtle sm:block">
          Arrow keys to choose, Enter to open, Escape to close.
        </p>
        <div role="status" className="sr-only">
          {query.trim() ? `${items.length} ${items.length === 1 ? "result" : "results"}` : ""}
        </div>
      </div>
    </div>
  );
};

export default memo(CommandPalette);
