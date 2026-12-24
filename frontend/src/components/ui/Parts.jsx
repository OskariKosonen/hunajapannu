import PickLink from "./PickLink";
import Clause from "./Clause";

/**
 * A sentence from lib/answers.js or lib/attackerAnswer.js. Those hand out lists
 * of parts (lib/parts.js) and not strings, so that the country in a headline
 * can be followed and a clause can filter the page.
 *
 * <Parts parts={answer.parts}
 *        filter={(f) => ({ set: { verdict: f.value }, active: verdict === f.value })} />
 *
 * @param {Array<{ text: string, pick?: string, filter?: object }>} parts
 * @param {function} [filter]  Turns a part's filter into a <Clause>'s props.
 *   Without it, or when it returns nothing, those words are plain text.
 */
const Parts = ({ parts, filter }) =>
  (parts ?? []).map((part, i) => {
    if (part.pick) {
      return (
        <PickLink key={i} pick={part.pick}>
          {part.text}
        </PickLink>
      );
    }
    const clause = part.filter && filter?.(part.filter);
    if (!clause) return part.text;
    return (
      <Clause key={i} {...clause}>
        {part.text}
      </Clause>
    );
  });

export default Parts;
