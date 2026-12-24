import { cx } from "../../lib/cx";

/**
 * One of a few options, in words: "All  Logins  Commands". Buttons with
 * aria-pressed rather than radios, so an option can carry a count or a mark.
 *
 * @param {Array<{value: string, label: React.ReactNode, title?: string}>} options
 */
const SegmentedControl = ({ options, value, onChange, label, className = "" }) => (
  <div role="group" aria-label={label} className={cx("flex flex-wrap items-center gap-x-6", className)}>
    {options.map((opt) => {
      const active = opt.value === value;
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={active}
          title={opt.title}
          onClick={() => onChange(opt.value)}
          className={cx(
            "inline-flex min-h-11 min-w-6 items-center justify-center gap-1.5 whitespace-nowrap border-b-[3px] text-sm transition-colors nav:min-h-9",
            active ? "border-honey text-fg" : "border-transparent text-fg-muted hover:text-fg"
          )}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);

export default SegmentedControl;
