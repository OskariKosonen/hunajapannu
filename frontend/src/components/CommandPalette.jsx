import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import { useModal } from "../hooks/useModal";
import { useCatalogue } from "../hooks/useCatalogue";
import { searchSite } from "../lib/siteSearch";
import { cx } from "../lib/cx";
import { GlobeIcon, KeyIcon, SearchIcon, TerminalIcon, XIcon } from "./ui/icons";

/**
 * Search over the whole site, from the header, Ctrl+K or "/".
 *
 * A dialog holding a combobox: focus stays in the field the whole time and
 * the highlighted result is announced through aria-activedescendant, so
 * typing, arrows and Enter all work without leaving it.
 */

const KIND_ICON = { address: GlobeIcon, commands: TerminalIcon, credentials: KeyIcon, technique: TerminalIcon };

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
    onGo(item.params);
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
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 sm:px-4 sm:pt-[12vh]"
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
        className="flex h-dvh w-full flex-col bg-surface shadow-2xl sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-lg sm:border sm:border-line-strong"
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
            placeholder="Page, IP, command, password"
            maxLength={200}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            enterKeyHint="go"
            // 16px: iOS zooms the page into any field with smaller text.
            className="h-12 min-w-0 flex-1 bg-transparent text-lg text-fg placeholder:text-fg-subtle focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="-mr-1.5 rounded-md p-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg transition-colors"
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
              <div id={`${baseId}-g-${g.id}`} className="px-2.5 pb-1 pt-2 text-xs text-fg-subtle">
                {g.title}
              </div>
              {g.items.map((item) => {
                const selected = item === items[current];
                const Icon = item.Icon || KIND_ICON[item.kind];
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
                      "flex min-h-[2.5rem] cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-base",
                      selected ? "bg-surface-3 text-fg" : "text-fg-muted"
                    )}
                  >
                    {Icon && <Icon size={16} className={selected ? "text-accent" : "text-fg-subtle"} />}
                    <span
                      className={cx(
                        "min-w-0 flex-1 truncate",
                        ["address", "commands", "credentials"].includes(item.kind) && "font-mono text-sm"
                      )}
                    >
                      {item.label}
                    </span>
                    {item.detail && (
                      <span className={cx("shrink-0 text-xs text-fg-subtle", item.kind === "technique" && "font-mono")}>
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
