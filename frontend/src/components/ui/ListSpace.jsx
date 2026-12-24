import { Skeleton } from "./states";

/**
 * A table on its way, with room for everything around its rows as well: the
 * header, which a phone does not have, and the ListFooter under a long one.
 * For a table with more of the page below it, where the few dozen pixels that
 * DataTable's own skeleton leaves out are a jump.
 *
 * {loading && rows.length === 0 ? <ListSpace rows={25} footer /> : <><DataTable … /> …</>}
 */
const ListSpace = ({ rows, rowClassName = "h-12", footer = false, className = "" }) => (
  <div className={className}>
    <Skeleton rows={rows} rowClassName={rowClassName} className="md:pt-[43px]" />
    {footer && <div className="h-16 md:h-[60px]" />}
  </div>
);

export default ListSpace;
