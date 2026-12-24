import OutLink from "../ui/OutLink";
import { GITHUB, LINKEDIN } from "../../lib/site";

/**
 * Who built this, and how to reach them. On the front page, on How it runs, in
 * the phone's menu and in the footer. The links are a finger tall on a phone.
 *
 * @param {React.ReactNode} [name]      What stands before the links.
 * @param {React.ReactNode} [children]  Further links, on wide screens only.
 */
const Byline = ({ name = "Oskari Kosonen", className = "", children }) => {
  const link = "link inline-flex min-h-11 items-center nav:min-h-8";
  return (
    <p className={`flex flex-wrap items-center gap-x-6 ${className}`}>
      <span className="font-medium text-fg">{name}</span>
      <span className="flex gap-x-5">
        <OutLink plain href={LINKEDIN} className={link}>
          LinkedIn
        </OutLink>
        <OutLink plain href={GITHUB} className={link}>
          GitHub
        </OutLink>
        {children}
      </span>
    </p>
  );
};

export default Byline;
