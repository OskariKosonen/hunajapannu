import { Fragment, memo } from "react";
import { cx } from "../../lib/cx";
import { useMediaQuery } from "../../hooks/useApi";
import { hrefFor } from "../../lib/nav";
import { isPlainClick } from "./plainClick";
import { EmptyState, ErrorNotice, Skeleton } from "./states";

/**
 * The one table: hairlines, sentence-case headers, tabular figures, no box and
 * never a scroll box. Its own loading, empty and error states.
 *
 * <DataTable label="Files" columns={COLUMNS} rows={page.shown} rowKey={(r) => r.sha256}
 *            loading={api.loading} error={api.error} onRetry={api.refetch} skeletonRows={25} />
 *
 * Below 768 px a row is two or three lines and no labels. Each column says
 * where it goes with `phone`:
 *   "title"  the first line, on the left
 *   "line"   a further line under it, on the left (the default)
 *   "aside"  on the right, one per line, in the order of the columns
 *   "hide"   not at all
 * A figure that needs its unit without a header gets it from `phoneRender`.
 *
 * Opening a row: give `open` and mark one column `opens`. That cell becomes
 * the row's link, which is what Tab reaches and a screen reader names; a click
 * anywhere else in the row does the same thing for the mouse. Links inside
 * other cells answer for themselves.
 *
 * @param {Array<{
 *   key: string,
 *   header: React.ReactNode,
 *   render?: (row, index) => React.ReactNode,
 *   align?: "left"|"right",
 *   mono?: boolean, nowrap?: boolean,
 *   width?: string,       // any width at all switches to table-layout: fixed
 *   className?: string,   // text colour and such, "text-fg" unless given
 *   opens?: boolean,
 *   phone?: "title"|"line"|"aside"|"hide",
 *   phoneRender?: (row, index) => React.ReactNode,
 * }>} columns
 * @param {string} [label]       The table's name for a screen reader.
 * @param {(row) => { changes: object, hash?: string, label?: string, go: () => void }
 *         | { onClick: () => void, label?: string } | null} [open]
 *   `changes` are query parameters, for a real address; `go` navigates to it.
 * @param {(row) => boolean} [isPicked]  Draws the row's title in honey.
 * @param {(row) => React.ReactNode} [renderDetail]  A full-width line under a row, or null.
 * @param {number} [skeletonRows]  Rows to hold the height of while loading: as
 *   many as will arrive, or whatever comes next is shoved off the screen.
 * @param {string} [skeletonRowClass]  Their height, when a row has two lines.
 */
const DataTable = ({
  columns,
  rows,
  rowKey,
  label,
  loading = false,
  error = "",
  errorLabel = "Could not load this",
  onRetry,
  emptyTitle = "No data yet.",
  emptyHint,
  open,
  isPicked,
  renderDetail,
  rowClassName,
  skeletonRows = 6,
  skeletonRowClass = "h-[76px] md:h-12",
  className = "",
}) => {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const keyOf = (row, i) => (rowKey ? rowKey(row, i) : i);

  if (rows.length === 0) {
    return (
      <div className={className}>
        {error ? (
          <ErrorNotice onRetry={onRetry} className="py-7">
            {errorLabel}: {error}
          </ErrorNotice>
        ) : loading ? (
          <Skeleton rows={skeletonRows} rowClassName={skeletonRowClass} />
        ) : (
          <EmptyState title={emptyTitle} hint={emptyHint} />
        )}
      </div>
    );
  }

  const cell = (col, row, i, action) => {
    const render = (isPhone && col.phoneRender) || col.render;
    const content = render ? render(row, i) : row[col.key] ?? "—";
    if (!col.opens || !action) return content;
    if (!action.changes) {
      return (
        <button type="button" onClick={action.onClick} aria-label={action.label} className="link text-left">
          {content}
        </button>
      );
    }
    return (
      <a
        href={hrefFor(action.changes, action.hash)}
        aria-label={action.label}
        onClick={(e) => {
          if (!isPlainClick(e)) return;
          e.preventDefault();
          action.go();
        }}
        className="link"
      >
        {content}
      </a>
    );
  };

  // The whole row for a mouse. A link in it has already done its own thing.
  const rowClick = (action) =>
    action
      ? (e) => {
          if (e.target.closest("a, button, summary") || window.getSelection()?.toString()) return;
          (action.go ?? action.onClick)();
        }
      : undefined;
  const lit = (row) => Boolean(isPicked?.(row));

  if (isPhone) {
    const place = (col) => col.phone ?? (col.primary ? "title" : "line");
    const title = columns.find((c) => place(c) === "title") ?? columns[0];
    const lines = columns.filter((c) => c !== title && place(c) === "line");
    const asides = columns.filter((c) => c !== title && place(c) === "aside");
    // Tables that have not said where things go keep a label beside each figure.
    const labelled = !columns.some((c) => c.phone);
    return (
      <ul aria-label={label} className={cx("divide-y divide-line", className)}>
        {rows.map((row, i) => {
          const action = open?.(row);
          return (
            <li key={keyOf(row, i)} onClick={rowClick(action)} className={cx("py-3 text-sm", rowClassName?.(row))}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div
                    className={cx(
                      "text-base [overflow-wrap:anywhere]",
                      title.mono && "mono",
                      lit(row) ? "text-honey" : "text-fg"
                    )}
                  >
                    {cell(title, row, i, action)}
                  </div>
                  {lines.map((col) => (
                    <div
                      key={col.key}
                      className={cx(
                        "[overflow-wrap:anywhere]",
                        labelled && "flex justify-between gap-4 tabular-nums",
                        col.mono && "mono",
                        col.className ?? "text-fg-muted"
                      )}
                    >
                      {labelled && <span className="shrink-0 text-fg-subtle">{col.header}</span>}
                      {labelled ? <span className="min-w-0 text-right">{cell(col, row, i, action)}</span> : cell(col, row, i, action)}
                    </div>
                  ))}
                </div>
                {asides.length > 0 && (
                  <div className="shrink-0 text-right tabular-nums">
                    {asides.map((col) => (
                      <div key={col.key} className={cx("leading-[25px]", col.className ?? "text-fg-muted")}>
                        {cell(col, row, i, action)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {renderDetail?.(row)}
            </li>
          );
        })}
      </ul>
    );
  }

  // Any fixed width switches the table to fixed layout, so one long unbroken
  // command cannot push the figures off the edge.
  const fixed = columns.some((c) => c.width);

  return (
    <table aria-label={label} className={cx("w-full text-sm", fixed && "table-fixed", className)}>
      <thead>
        <tr>
          {columns.map((col) => (
            <th
              key={col.key}
              scope="col"
              style={col.width ? { width: col.width } : undefined}
              className={cx(
                "whitespace-nowrap border-b border-line-strong py-2.5 pr-5 font-normal text-fg-subtle last:pr-0",
                col.align === "right" ? "text-right" : "text-left"
              )}
            >
              {col.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => {
          const action = open?.(row);
          const detail = renderDetail?.(row);
          return (
            <Fragment key={keyOf(row, i)}>
              <tr
                onClick={rowClick(action)}
                className={cx(
                  "border-b border-line transition-colors duration-100 last:border-b-0 hover:bg-surface-2",
                  action && "cursor-pointer",
                  detail && "border-b-0",
                  rowClassName?.(row)
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cx(
                      "py-3 pr-5 align-top last:pr-0",
                      col.align === "right" && "text-right",
                      col.mono && "mono [overflow-wrap:anywhere]",
                      col.nowrap && "whitespace-nowrap",
                      lit(row) && (col.phone === "title" || col.primary) ? "text-honey" : (col.className ?? "text-fg")
                    )}
                  >
                    {cell(col, row, i, action)}
                  </td>
                ))}
              </tr>
              {detail && (
                <tr className="border-b border-line last:border-b-0">
                  <td colSpan={columns.length} className="pb-4">
                    {detail}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
};

export default memo(DataTable);
