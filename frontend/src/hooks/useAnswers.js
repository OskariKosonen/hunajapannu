import { useMemo } from "react";
import { useApi, buildUrl } from "./useApi";
import { API, PAGE_SIZE } from "../lib/api";
import { answersFrom } from "../lib/answers";

/**
 * The answers to the site's questions, by page id, plus `now`. Each is what
 * lib/answers.js makes of it: { parts, text, detail, state }. Until its figures
 * are here an answer is a sentence without any, so there is always one to show.
 *
 *   const { left } = useAnswers(["left"]);
 *   <PageHeading answer={<Parts parts={left.parts} filter={…} />} />
 *
 * Asks only for what the named ones need. The requests are the same wherever
 * an answer is shown, so a page and the link to it cannot disagree.
 *
 * @param {string[]} [ids]  All of them unless given.
 */
export function useAnswers(ids) {
  const url = (needs, address) => (!ids || needs.some((id) => ids.includes(id)) ? address : null);
  const summary = useApi(url(["who", "now"], API.SUMMARY)).raw;
  const concentration = useApi(url(["who"], API.CONCENTRATION)).raw;
  const topAsn = useApi(url(["who"], buildUrl(API.TOP_ASN, { limit: PAGE_SIZE.STRIP }))).raw;
  const anatomy = useApi(url(["guess"], API.CREDS_ANATOMY)).raw;
  const commands = useApi(url(["inside"], buildUrl(API.COMMANDS, { limit: PAGE_SIZE.ANSWER_COMMANDS }))).raw;
  // One row: the totals and verdicts beside it are of all files.
  const files = useApi(url(["left"], buildUrl(API.FILES, { limit: 1 }))).raw;
  return useMemo(
    () => answersFrom({ summary, concentration, topAsn, anatomy, commands, files }),
    [summary, concentration, topAsn, anatomy, commands, files]
  );
}
