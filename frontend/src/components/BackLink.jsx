import { goBack } from "../lib/nav";
import { pageParams } from "../lib/pages";
import { ArrowLeftIcon } from "./ui/icons";

/**
 * The way back from a page that was opened from another: to where the reader
 * was, scrolled as they left it. Somebody who came by a link has no such
 * place, and gets the front page.
 */
const BackLink = ({ className = "" }) => (
  <button
    type="button"
    onClick={() => goBack(pageParams("overview"))}
    className={`-ml-1 inline-flex min-h-11 items-center gap-2 text-sm text-fg-muted hover:text-honey ${className}`}
  >
    <ArrowLeftIcon size={16} />
    Back
  </button>
);

export default BackLink;
