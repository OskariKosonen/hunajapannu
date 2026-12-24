import { memo } from "react";
import { SearchIcon, XIcon } from "./icons";

/**
 * A search field: a line to write on. The value is the parent's, who debounces
 * it before it reaches the API, so typing does not fire a request per key.
 *
 * @param {string} placeholder         What can be searched for. Also the field's name.
 * @param {React.ReactNode} [resultLabel]  "476 files", beside the field.
 */
const SearchInput = ({ value, onChange, placeholder, resultLabel, className = "" }) => (
  <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 ${className}`}>
    <div className="relative w-full max-w-md border-b-[1.5px] border-line-strong focus-within:border-honey">
      <SearchIcon
        size={18}
        className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-fg-subtle"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-12 w-full bg-transparent pl-8 pr-10 text-base text-fg placeholder:text-fg-subtle focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute -right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-fg-muted hover:text-fg"
        >
          <XIcon size={16} />
        </button>
      )}
    </div>
    {resultLabel && (
      <span role="status" className="whitespace-nowrap text-sm tabular-nums text-fg-subtle">
        {resultLabel}
      </span>
    )}
  </div>
);

export default memo(SearchInput);
