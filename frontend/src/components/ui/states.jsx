import Button from "./Button";
import { cx } from "../../lib/cx";
import { useApiDown } from "../../hooks/useApiStatus";

/**
 * A list on its way: its hairlines, at the height its rows will have, so that
 * nothing below moves when they come. Still, not pulsing.
 *
 * @param {number} [rows]   As many as will arrive.
 * @param {string} [rowClassName]  Their height, "h-12" unless told otherwise.
 */
export const Skeleton = ({ rows = 4, rowClassName = "h-12", className = "" }) => (
  <div className={className} aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className={cx("border-b border-line", rowClassName)} />
    ))}
  </div>
);

/** Nothing to show, in a plain sentence, with an optional second one. */
export const EmptyState = ({ title, hint, className = "" }) => (
  <div className={cx("py-7", className)}>
    <p className="text-base text-fg-muted">{title}</p>
    {hint && <p className="mt-1 text-sm text-fg-subtle">{hint}</p>}
  </div>
);

/**
 * A request that failed, where its answer would have been. The rest of the
 * page still works. When the whole API is down the shell says so once, at the
 * top, and each part of the page stays quiet instead of repeating it.
 *
 * @param {function} [onRetry]  useApi()'s refetch.
 */
export const ErrorNotice = ({ children, onRetry, className = "" }) => {
  const apiDown = useApiDown();
  if (apiDown) return <p className={cx("text-sm text-fg-subtle", className)}>Not available right now.</p>;
  return (
    <div className={cx("flex flex-wrap items-center gap-x-4 gap-y-2 text-base text-danger", className)}>
      <p className="min-w-0">{children}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
};
