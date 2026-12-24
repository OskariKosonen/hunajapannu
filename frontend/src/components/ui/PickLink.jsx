import Clause from "./Clause";
import { usePick } from "../../hooks/usePick";

/**
 * Something the reader can follow: press it and it is honey everywhere it
 * turns up, on this page and the others, until they let go of it.
 *
 * <PickLink pick={pickKey("cc", "CZ")}>Czechia</PickLink>
 *
 * @param {string} pick       From pickKey() or credPick() in lib/picks.js.
 * @param {boolean} [plain]   Without the underline, inside tables and lists.
 */
const PickLink = ({ pick, plain = false, className = "", children, ...rest }) => {
  const { isPicked } = usePick();
  if (!pick) return children;
  return (
    <Clause set={{ pick }} active={isPicked(pick)} plain={plain} className={className} {...rest}>
      {children}
    </Clause>
  );
};

export default PickLink;
