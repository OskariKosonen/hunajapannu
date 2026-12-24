import { useRef } from "react";
import { cx } from "../../lib/cx";

/**
 * Switches between panels in the same place: Countries and Networks, one
 * attacker's visits. A tablist with roving focus: Tab lands on the active one,
 * arrows move, Home and End jump.
 *
 * The caller renders the panel with role="tabpanel", id `${idPrefix}-panel`
 * and aria-labelledby `${idPrefix}-${value}`.
 *
 * @param {Array<{id: string, label: React.ReactNode, hint?: React.ReactNode}>} tabs
 *   `hint` is a second, quieter line.
 */
const Tabs = ({ tabs, value, onChange, label, idPrefix = "tab", className = "" }) => {
  const refs = useRef({});
  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = {
      ArrowRight: (i + 1) % tabs.length,
      ArrowLeft: (i - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("flex flex-wrap gap-x-8 border-b border-line", className)}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-${t.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cx(
              "-mb-px min-h-11 border-b-[3px] py-2 text-left text-base transition-colors",
              active ? "border-honey text-fg" : "border-transparent text-fg-muted hover:text-fg"
            )}
          >
            {t.label}
            {t.hint && <span className="block text-sm tabular-nums text-fg-subtle">{t.hint}</span>}
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
