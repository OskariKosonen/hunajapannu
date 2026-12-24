import Button from "./Button";
import { formatNumber } from "../../lib/format";

/**
 * Under a long list: a button for the next page, and how much of the list is
 * on screen. Takes useShowMore().footer as its props. Once every loaded row is
 * showing and the server holds more, it points at the search, which is how to
 * reach the rest.
 */
const ListFooter = ({ shown, loaded, total, onMore, step = 25, searchable = true }) => {
  const all = total ?? loaded;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-subtle">
      {shown < loaded && (
        <Button onClick={onMore}>Show {formatNumber(Math.min(step, loaded - shown))} more</Button>
      )}
      <span className="tabular-nums">
        Showing {formatNumber(shown)} of {formatNumber(all)}
        {shown >= loaded && all > loaded && searchable ? ". Search to find the rest." : ""}
      </span>
    </div>
  );
};

export default ListFooter;
