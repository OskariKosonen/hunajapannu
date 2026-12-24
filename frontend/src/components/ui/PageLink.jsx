import { goTo, hrefFor } from "../../lib/nav";
import { pageParams } from "../../lib/pages";
import { isPlainClick } from "./plainClick";

/**
 * A link to one of the site's pages. A real address, so it opens in a new tab
 * and can be copied; a plain click changes the page without a reload.
 *
 * <PageLink to="running" hash="incidents">Read the incidents</PageLink>
 * <PageLink to="inside" params={{ tag: "T1105" }} plain>…</PageLink>
 *
 * @param {string} to        Page id, see lib/pages.js.
 * @param {string} [hash]    Id of the part of the page to land on.
 * @param {object} [params]  Filters to open it with.
 * @param {boolean} [plain]  Without the underline, for a link that has a look of its own.
 */
const PageLink = ({ to, hash = "", params, plain = false, className = "", onClick, children, ...rest }) => {
  const changes = pageParams(to, params);
  return (
    <a
      href={hrefFor(changes, hash)}
      className={`${plain ? "" : "link"} ${className}`}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || !isPlainClick(e)) return;
        e.preventDefault();
        goTo(changes, hash);
      }}
      {...rest}
    >
      {children}
    </a>
  );
};

export default PageLink;
