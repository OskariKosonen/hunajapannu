import { memo } from "react";
import PageHeading from "../components/ui/PageHeading";
import PageLink from "../components/ui/PageLink";
import { NAV_PAGES, pageById } from "../lib/pages";

/** For a path that leads nowhere: what the site has instead. */
const NotFoundPage = () => (
  <>
    <PageHeading question="Page not found" answer="There is no page at this address.">
      <p className="mt-5 max-w-[40em] text-lede text-fg-muted">
        The link may be mistyped. Everything on this site is under one of these questions.
      </p>
    </PageHeading>
    <ul className="mt-10 max-w-3xl border-b border-line">
      {[pageById("overview"), ...NAV_PAGES].map((p) => (
        <li key={p.id} className="border-t border-line">
          <PageLink to={p.id} plain className="flex min-h-14 flex-wrap items-baseline justify-between gap-x-8 py-3.5 hover:text-honey">
            <span className="text-xl font-medium tracking-[-0.018em]">{p.question}</span>
            <span className="text-fg-subtle">{p.label}</span>
          </PageLink>
        </li>
      ))}
    </ul>
    <div className="h-section" />
  </>
);

export default memo(NotFoundPage);
