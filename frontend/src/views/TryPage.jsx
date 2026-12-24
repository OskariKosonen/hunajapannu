import { memo, useCallback } from "react";
import PageHeading from "../components/ui/PageHeading";
import TryView from "./TryView";
import { goTo } from "../lib/nav";
import { pageById, pageParams } from "../lib/pages";

const TryPage = ({ onOpenSession }) => {
  const navigate = useCallback((id) => goTo(pageParams(id)), []);
  return (
    <>
      <PageHeading question={pageById("try").question} answer="Log in to a made-up server and run what the bots run." />
      <div className="mt-10">
        <TryView onOpenSession={onOpenSession} onNavigate={navigate} />
      </div>
    </>
  );
};

export default memo(TryPage);
