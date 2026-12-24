import { useRef } from "react";
import { createPortal } from "react-dom";
import Byline from "./Byline";
import PageLink from "../ui/PageLink";
import { LogoMark } from "../ui/icons";
import { QUESTIONS } from "../../lib/answers";
import { NAV_PAGES, pageById } from "../../lib/pages";
import { useModal } from "../../hooks/useModal";
import { useAnswers } from "../../hooks/useAnswers";

/**
 * The phone's navigation: every question with its answer already under it, so
 * the menu itself is worth reading. Fills the screen.
 */
const QuestionsMenu = ({ current, onClose }) => {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const answers = useAnswers();
  useModal(panelRef, { onClose, initialFocusRef: closeRef });

  const row = "block border-t border-line py-4";
  // Out of the header, whose own layer it would otherwise be confined to.
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Questions"
      className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-canvas pb-10"
    >
      <div className="wrap flex h-[60px] items-center justify-between">
        <PageLink to="overview" plain onClick={onClose} className="flex min-h-11 items-center gap-2.5">
          <LogoMark size={32} />
          <span className="text-[18px] font-medium tracking-[-0.02em]">hunajapannu.fi</span>
        </PageLink>
        <button ref={closeRef} type="button" onClick={onClose} className="min-h-11 pl-3">
          Close
        </button>
      </div>
      <nav aria-label="Questions" className="wrap">
        <ul>
          {NAV_PAGES.map((p) => (
            <li key={p.id}>
              <PageLink to={p.id} plain onClick={onClose} aria-current={p.id === current ? "page" : undefined} className={row}>
                <span className="block text-base text-honey">{p.question}</span>
                <strong className="mt-0.5 block text-xl font-medium tracking-[-0.02em]">{answers[p.id].text}</strong>
              </PageLink>
            </li>
          ))}
          <li>
            <PageLink to="overview" hash="now" plain onClick={onClose} className={row}>
              <span className="block text-base text-honey">{QUESTIONS.now}</span>
              <strong className="mt-0.5 block text-xl font-medium tracking-[-0.02em]">{answers.now.text}</strong>
            </PageLink>
          </li>
          <li>
            <PageLink to="try" plain onClick={onClose} className={row}>
              <span className="block text-base text-honey">{pageById("try").question}</span>
              <strong className="mt-0.5 block text-xl font-medium tracking-[-0.02em]">Try it on a simulated server.</strong>
            </PageLink>
          </li>
        </ul>
        <Byline className="border-t border-line pt-3" />
      </nav>
    </div>,
    document.body
  );
};

export default QuestionsMenu;
