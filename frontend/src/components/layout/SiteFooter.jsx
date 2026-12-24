import Byline from "./Byline";
import PageLink from "../ui/PageLink";
import { useRefresh } from "../../hooks/useRefresh";
import { TIME_ZONE, TIME_ZONE_LABEL, formatClock } from "../../lib/format";

const SiteFooter = () => {
  const { lastUpdated, refresh } = useRefresh();
  const link = "link inline-flex min-h-11 items-center nav:min-h-8";
  return (
    <footer className="border-t border-line text-sm text-fg-subtle">
      <div className="wrap py-7">
        <div className="flex flex-wrap items-center justify-between gap-x-10">
          <Byline name="Built and run by Oskari Kosonen" />
          <p className="flex flex-wrap items-center gap-x-6">
            <PageLink to="running" hash="data" plain className={link}>
              Download the data
            </PageLink>
            <a href="/.well-known/security.txt" className={link}>
              security.txt
            </a>
            <span>MIT licensed</span>
          </p>
        </div>
        <p className="mt-3 max-w-3xl">
          <em>Hunajapannu</em> is Finnish for honey pot. Times in {TIME_ZONE}
          {TIME_ZONE_LABEL ? ` (${TIME_ZONE_LABEL})` : ""}, days in UTC.
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 tabular-nums">
          Updated {formatClock(lastUpdated)}, and again every two minutes.
          <button type="button" onClick={refresh} className={link}>
            Update now
          </button>
        </p>
      </div>
    </footer>
  );
};

export default SiteFooter;
